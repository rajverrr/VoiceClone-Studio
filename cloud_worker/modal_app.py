"""Modal Serverless GPU Worker for VoiceClone Studio.

Runs 100% commercially cleared models:
- Qwen/Qwen3-TTS-12Hz-1.7B-Base (Apache 2.0)
- Systran/faster-whisper-large-v3-turbo (MIT)
- ffmpeg (LGPL/GPL CLI media extraction & mastering)

Deploys to Modal Starter ($0/mo + $30/mo free credits, scales to 0 GPUs when idle).
"""

from __future__ import annotations

import hmac
import hashlib
import os
import re
import subprocess
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

import modal

APP_NAME = "voiceclone-studio-gpu"
MODEL_CACHE_VOL = modal.Volume.from_name("voiceclone-hf-cache", create_if_missing=True)

image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("ffmpeg", "libsndfile1", "sox")
    .pip_install(
        "torch>=2.4.0",
        "qwen-tts>=0.1.0",
        "faster-whisper>=1.1.0",
        "nvidia-cublas-cu12",
        "nvidia-cudnn-cu12",
        "soundfile>=0.12.1",
        "numpy>=1.26.0",
        "scipy>=1.13.0",
        "fastapi[standard]>=0.115.0",
        "httpx>=0.27.0",
        "pydantic>=2.9.0",
    )
    .run_commands(
        'python -c \'import glob, pathlib; dirs = sorted({str(pathlib.Path(p).parent) for p in glob.glob("/usr/local/lib/python*/site-packages/nvidia/*/lib/*.so*")}); pathlib.Path("/etc/ld.so.conf.d/nvidia-pip.conf").write_text("\\n".join(dirs) + "\\n")\' && ldconfig'
    )
    .env({"HF_HOME": "/cache/huggingface"})
)

app = modal.App(name=APP_NAME, image=image)

TARGET_SR = 24000
_ABBREV_RE = re.compile(
    r"\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|etc|e\.g|i\.e|a\.m|p\.m|U\.S|U\.K|No|Fig|Inc|Ltd)\.",
    re.IGNORECASE,
)


@dataclass
class ScriptChunk:
    text: str
    pause_after_sec: float


def _chunk_script(script: str, max_chars: int = 210) -> list[ScriptChunk]:
    cleaned = script.replace("\r\n", "\n").strip()
    if not cleaned:
        return []
    paragraphs = [p.strip() for p in re.split(r"\n\s*\n+", cleaned) if p.strip()]
    chunks: list[ScriptChunk] = []

    for p_idx, para in enumerate(paragraphs):
        line = re.sub(r"\s*\n\s*", " ", para)
        line = re.sub(r"\s{2,}", " ", line).strip()
        protected = _ABBREV_RE.sub(lambda m: m.group(0).replace(".", "<DOT>"), line)
        raw_sents = re.split(r"(?<=[.!?])\s+", protected)
        sents = [s.replace("<DOT>", ".").strip() for s in raw_sents if s.strip()]

        for s_idx, sent in enumerate(sents):
            if sent[-1] not in ".!?,;:":
                sent += "."
            parts = [sent] if len(sent) <= max_chars else re.split(r"(?<=[,;:\u2014-])\s+", sent)
            buf = ""
            sub_list: list[str] = []
            for part in parts:
                cand = f"{buf} {part}".strip() if buf else part
                if len(cand) <= max_chars:
                    buf = cand
                else:
                    if buf:
                        sub_list.append(buf)
                    buf = part
            if buf:
                sub_list.append(buf)

            for c_idx, sub in enumerate(sub_list):
                is_last_c = c_idx == len(sub_list) - 1
                is_last_s = s_idx == len(sents) - 1
                is_last_p = p_idx == len(paragraphs) - 1
                if is_last_p and is_last_s and is_last_c:
                    pause = 0.0
                elif is_last_s and is_last_c:
                    pause = 0.55
                elif is_last_c:
                    pause = 0.25
                else:
                    pause = 0.12
                chunks.append(ScriptChunk(text=sub, pause_after_sec=pause))
    return chunks


def _prepare_reference_wav(input_media: Path, output_wav: Path, start_sec: Optional[float], end_sec: Optional[float]) -> float:
    import numpy as np
    import soundfile as sf

    raw_wav = output_wav.with_name("raw_24k.wav")
    subprocess.run(
        [
            "ffmpeg", "-y", "-i", str(input_media), "-vn",
            "-ac", "1", "-ar", str(TARGET_SR),
            "-af", "highpass=f=70", "-c:a", "pcm_s16le", str(raw_wav),
        ],
        check=True,
        capture_output=True,
    )
    audio, sr = sf.read(raw_wav, dtype="float32")
    if audio.ndim > 1:
        audio = np.mean(audio, axis=1)
    dur = len(audio) / sr
    if dur < 1.5:
        raise ValueError("Reference audio/video must contain at least 1.5 seconds of speech.")

    if start_sec is not None or end_sec is not None:
        s_idx = max(0, int((start_sec or 0.0) * sr))
        e_idx = min(len(audio), int((end_sec if end_sec is not None else dur) * sr))
        clipped = audio[s_idx:e_idx]
    elif dur > 12.0:
        # Select cleanest 10s speech-dense window
        win = int(10.0 * sr)
        step = int(0.5 * sr)
        fl = int(0.02 * sr)
        peak_all = float(np.max(np.abs(audio))) + 1e-9
        best_s, best_score = 0, -1.0
        for s in range(0, max(1, len(audio) - win + 1), step):
            seg = audio[s : s + win]
            frames = seg[: (len(seg) // fl) * fl].reshape(-1, fl)
            frms = np.sqrt(np.mean(frames * frames, axis=1) + 1e-12)
            ratio = float(np.mean(frms > 0.04 * peak_all))
            clip_pen = float(np.mean(np.abs(seg) > 0.98)) * 10.0
            score = ratio * 2.0 - clip_pen
            if score > best_score:
                best_score, best_s = score, s
        clipped = audio[best_s : best_s + win]
    else:
        clipped = audio

    clipped = clipped - float(np.mean(clipped))
    rms = float(np.sqrt(np.mean(clipped * clipped) + 1e-12))
    if rms > 1e-6:
        gain = min(0.10 / rms, 0.85 / (float(np.max(np.abs(clipped))) + 1e-9))
        clipped = np.clip(clipped * gain, -0.99, 0.99)

    sf.write(output_wav, clipped.astype(np.float32), sr, subtype="PCM_16")
    return len(clipped) / sr


def _stitch_and_master(audios: list, chunks: list[ScriptChunk], sr: int) -> object:
    import numpy as np

    fade = max(1, int(sr * 0.018))
    pieces = []
    for idx, (wav, ch) in enumerate(zip(audios, chunks)):
        seg = np.asarray(wav, dtype=np.float32).copy()
        if len(seg) > 2 * fade:
            seg[:fade] *= np.linspace(0.0, 1.0, fade, dtype=np.float32)
            seg[-fade:] *= np.linspace(1.0, 0.0, fade, dtype=np.float32)
        rms = float(np.sqrt(np.mean(seg * seg) + 1e-12))
        if rms > 1e-5:
            gain = min(0.105 / rms, 3.0)
            pk = float(np.max(np.abs(seg)))
            if pk * gain > 0.92:
                gain = 0.92 / pk
            seg *= gain
        pieces.append(seg)
        if idx < len(audios) - 1 and ch.pause_after_sec > 0:
            pieces.append(np.zeros(int(ch.pause_after_sec * sr), dtype=np.float32))
    combined = np.concatenate(pieces, axis=0)
    pk = float(np.max(np.abs(combined)))
    if pk > 0.94:
        combined *= 0.94 / pk
    return combined


@app.cls(
    gpu="L4",
    timeout=600,
    scaledown_window=120,
    volumes={"/cache/huggingface": MODEL_CACHE_VOL},
    secrets=[modal.Secret.from_name("voiceclone-secrets")],
)
class VoiceCloneWorker:
    """Keeps Qwen3-TTS 1.7B Base + Whisper warm in VRAM during active bursts."""

    @modal.enter()
    def load_models(self) -> None:
        import torch
        from faster_whisper import WhisperModel
        from qwen_tts import Qwen3TTSModel

        self.tts = Qwen3TTSModel.from_pretrained(
            "Qwen/Qwen3-TTS-12Hz-1.7B-Base",
            device_map="cuda:0",
            dtype=torch.bfloat16,
        )
        self.whisper = WhisperModel("large-v3-turbo", device="cuda", compute_type="float16")
        MODEL_CACHE_VOL.commit()

    def _run_job(self, payload: dict) -> dict:
        import httpx
        import numpy as np
        import soundfile as sf

        job_id = payload["job_id"]
        script = payload["script"]
        ref_download_url = payload["ref_download_url"]
        ref_ext = payload.get("ref_ext", ".mp4")
        ref_text_override = (payload.get("ref_text") or "").strip()
        language = payload.get("language", "English")
        start_sec = payload.get("start_sec")
        end_sec = payload.get("end_sec")
        wav_upload_url = payload["wav_upload_url"]
        mp3_upload_url = payload["mp3_upload_url"]
        webhook_url = payload["webhook_url"]
        webhook_secret = os.environ["WORKER_WEBHOOK_SECRET"]

        def sign_and_post(body: dict) -> None:
            import json

            serialized = json.dumps(body).encode("utf-8")
            sig = hmac.new(webhook_secret.encode("utf-8"), serialized, hashlib.sha256).hexdigest()
            httpx.post(
                webhook_url,
                content=serialized,
                headers={"Content-Type": "application/json", "X-Worker-Signature": sig},
                timeout=30.0,
            ).raise_for_status()

        try:
            with tempfile.TemporaryDirectory() as td:
                td_path = Path(td)
                raw_media = td_path / f"input{ref_ext}"
                with httpx.stream("GET", ref_download_url, timeout=120.0) as r:
                    r.raise_for_status()
                    with raw_media.open("wb") as f:
                        for chunk in r.iter_bytes():
                            f.write(chunk)

                ref_wav = td_path / "reference_24k.wav"
                _prepare_reference_wav(raw_media, ref_wav, start_sec, end_sec)

                if ref_text_override:
                    ref_text = ref_text_override
                else:
                    segs, _ = self.whisper.transcribe(str(ref_wav), beam_size=5, condition_on_previous_text=False)
                    ref_text = " ".join(s.text.strip() for s in segs).strip()
                    if ref_text and ref_text[-1] not in ".!?":
                        ref_text += "."

                if not ref_text:
                    raise ValueError("No clear speech detected in reference media.")

                chunks = _chunk_script(script)
                if not chunks:
                    raise ValueError("Script cannot be empty.")

                # Build reusable voice prompt once for the whole script
                voice_prompt = self.tts.create_voice_clone_prompt(
                    ref_audio=str(ref_wav),
                    ref_text=ref_text,
                    x_vector_only_mode=False,
                )

                audios = []
                out_sr = TARGET_SR
                for ch in chunks:
                    wavs, sr = self.tts.generate_voice_clone(
                        text=ch.text,
                        language=language,
                        voice_clone_prompt=voice_prompt,
                    )
                    out_sr = sr
                    audios.append(np.asarray(wavs[0], dtype=np.float32))

                final_audio = _stitch_and_master(audios, chunks, sr=out_sr)
                out_wav = td_path / "output.wav"
                out_mp3 = td_path / "output.mp3"
                sf.write(out_wav, final_audio, out_sr, subtype="PCM_16")
                subprocess.run(
                    ["ffmpeg", "-y", "-i", str(out_wav), "-codec:a", "libmp3lame", "-b:a", "192k", str(out_mp3)],
                    check=True,
                    capture_output=True,
                )

                for file_path, upload_url, ctype in [
                    (out_wav, wav_upload_url, "audio/wav"),
                    (out_mp3, mp3_upload_url, "audio/mpeg"),
                ]:
                    put_res = httpx.put(
                        upload_url,
                        content=file_path.read_bytes(),
                        headers={"Content-Type": ctype},
                        timeout=120.0,
                    )
                    put_res.raise_for_status()

                duration_sec = round(len(final_audio) / out_sr, 2)
                sign_and_post(
                    {
                        "job_id": job_id,
                        "status": "completed",
                        "ref_text": ref_text,
                        "duration_sec": duration_sec,
                        "chunks_count": len(chunks),
                    }
                )
                return {"ok": True, "job_id": job_id, "duration_sec": duration_sec}
        except Exception as exc:
            sign_and_post(
                {
                    "job_id": job_id,
                    "status": "failed",
                    "error": str(exc)[:500],
                }
            )
            return {"ok": False, "job_id": job_id, "error": str(exc)}

    @modal.method()
    def process_async(self, payload: dict) -> dict:
        return self._run_job(payload)


try:
    from fastapi import HTTPException, Request
except ImportError:  # Local non-FastAPI static parse fallback
    HTTPException = Exception  # type: ignore[misc,assignment]
    Request = object  # type: ignore[misc,assignment]


@app.function(secrets=[modal.Secret.from_name("voiceclone-secrets")])
@modal.fastapi_endpoint(method="POST")
async def enqueue_job(request: Request):
    """Authenticated HTTP endpoint called by Supabase Edge Function `start-clone-job`."""
    header_token = request.headers.get("x-worker-token")
    expected = os.environ["WORKER_AUTH_TOKEN"]
    if not header_token or not hmac.compare_digest(header_token, expected):
        raise HTTPException(status_code=401, detail="Unauthorized worker request")

    payload = await request.json()
    worker = VoiceCloneWorker()
    call = await worker.process_async.spawn.aio(payload)
    return {"accepted": True, "modal_call_id": call.object_id, "job_id": payload["job_id"]}
