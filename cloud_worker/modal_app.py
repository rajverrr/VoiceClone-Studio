"""Modal Serverless GPU Workers for VoiceClone Studio.

Runs 100% commercially cleared open-source models:
- Resemble AI Chatterbox TTS (MIT) — expressive conversational English voice cloning
- Qwen/Qwen3-TTS-12Hz-1.7B-Base (Apache 2.0) — Hindi, Hinglish, Indian-English & multilingual accents
- Systran/faster-whisper-large-v3-turbo (MIT) — verbatim reference transcription
- ffmpeg (LGPL/GPL CLI media extraction & mastering)

Deploys to Modal Starter ($0/mo + $30/mo free credits, scales to 0 GPUs when idle).
"""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import re
import subprocess
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from pathlib import Path
from typing import Callable, Optional

import modal

from voice_agent.script_cues import compile_script, plan_chunks, render_timeline

APP_NAME = "voiceclone-studio-gpu"
MODEL_CACHE_VOL = modal.Volume.from_name("voiceclone-hf-cache", create_if_missing=True)

_LDCONFIG_CMD = (
    'python -c \'import glob, pathlib; dirs = sorted({str(pathlib.Path(p).parent) '
    'for p in glob.glob("/usr/local/lib/python*/site-packages/nvidia/*/lib/*.so*")}); '
    'pathlib.Path("/etc/ld.so.conf.d/nvidia-pip.conf").write_text("\\n".join(dirs) + "\\n") if dirs else None\' '
    "&& ldconfig"
)

qwen_image = (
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
    .run_commands(_LDCONFIG_CMD)
    .env({"HF_HOME": "/cache/huggingface"})
    .add_local_python_source("voice_agent")
)

chatterbox_image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("ffmpeg", "libsndfile1", "sox", "git", "build-essential")
    .run_commands("pip install --upgrade pip 'setuptools<81' wheel")
    .pip_install("numpy>=1.25.2,<1.26.0")
    .pip_install(
        "torch==2.6.0",
        "torchaudio==2.6.0",
        index_url="https://download.pytorch.org/whl/cu124",
    )
    .pip_install(
        "chatterbox-tts",
        "soundfile>=0.12.1",
        "scipy>=1.13.0",
        "fastapi[standard]>=0.115.0",
        "httpx>=0.27.0",
        "pydantic>=2.9.0",
    )
    .run_commands(_LDCONFIG_CMD)
    .env({"HF_HOME": "/cache/huggingface"})
    .add_local_python_source("voice_agent")
)

# Backwards-compatible alias for local helper scripts
image = qwen_image

app = modal.App(name=APP_NAME, image=qwen_image)

TARGET_SR = 24000
_ABBREV_RE = re.compile(
    r"\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|etc|e\.g|i\.e|a\.m|p\.m|U\.S|U\.K|No|Fig|Inc|Ltd)\.",
    re.IGNORECASE,
)


@dataclass
class ScriptChunk:
    text: str
    pause_after_sec: float


def _split_long_sentence(sentence: str, max_chars: int) -> list[str]:
    if len(sentence) <= max_chars:
        return [sentence]
    parts = re.split(r"(?<=[,;:\u2014-])\s+", sentence)
    sub_list: list[str] = []
    buf = ""
    for part in parts:
        part = part.strip()
        if not part:
            continue
        cand = f"{buf} {part}".strip() if buf else part
        if len(cand) <= max_chars:
            buf = cand
        else:
            if buf:
                sub_list.append(buf)
            if len(part) <= max_chars:
                buf = part
            else:
                words = part.split()
                wbuf = ""
                for w in words:
                    wcand = f"{wbuf} {w}".strip() if wbuf else w
                    if len(wcand) <= max_chars:
                        wbuf = wcand
                    else:
                        if wbuf:
                            sub_list.append(wbuf)
                        wbuf = w
                buf = wbuf
    if buf:
        sub_list.append(buf)
    return sub_list


def _chunk_script(script: str, max_chars: int = 440) -> list[ScriptChunk]:
    """Group sentences into cohesive paragraphs/blocks to preserve human breath and prosody."""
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

        # Merge consecutive sentences up to max_chars so prosody flows across clauses
        blocks: list[str] = []
        buf = ""
        for sent in sents:
            if sent[-1] not in ".!?,;:":
                sent += "."
            if len(sent) > max_chars:
                if buf:
                    blocks.append(buf)
                    buf = ""
                blocks.extend(_split_long_sentence(sent, max_chars=max_chars))
            else:
                cand = f"{buf} {sent}".strip() if buf else sent
                if len(cand) <= max_chars:
                    buf = cand
                else:
                    if buf:
                        blocks.append(buf)
                    buf = sent
        if buf:
            blocks.append(buf)

        is_last_p = p_idx == len(paragraphs) - 1
        for b_idx, block in enumerate(blocks):
            is_last_b = b_idx == len(blocks) - 1
            if is_last_p and is_last_b:
                pause = 0.0
            elif is_last_b:
                pause = 0.38
            else:
                pause = 0.14
            chunks.append(ScriptChunk(text=block, pause_after_sec=pause))
    return chunks


def _trim_silence(audio, sr: int, threshold_db: float = -38.0, pad_ms: int = 90):
    """Trim dead leading/trailing silence while preserving natural breath onset/decay."""
    import numpy as np

    if len(audio) < int(sr * 0.15):
        return audio, 0, len(audio)
    frame_len = max(1, int(sr * 0.02))
    hop = max(1, frame_len // 2)
    n_frames = max(1, (len(audio) - frame_len) // hop + 1)
    rms_frames = np.empty(n_frames, dtype=np.float32)
    for i in range(n_frames):
        seg = audio[i * hop : i * hop + frame_len]
        rms_frames[i] = float(np.sqrt(np.mean(seg * seg) + 1e-12))

    peak = float(np.max(rms_frames)) + 1e-12
    rel_db = 20.0 * np.log10(rms_frames / peak + 1e-12)
    active = np.where(rel_db > threshold_db)[0]
    if len(active) == 0:
        return audio, 0, len(audio)

    pad = int(sr * pad_ms / 1000.0)
    start_idx = max(0, int(active[0] * hop) - pad)
    end_idx = min(len(audio), int(active[-1] * hop + frame_len) + pad)
    return audio[start_idx:end_idx], start_idx, end_idx


def _prepare_reference_wav(
    input_media: Path,
    output_wav: Path,
    start_sec: Optional[float],
    end_sec: Optional[float],
    max_reference_seconds: int = 10,
) -> float:
    import numpy as np
    import soundfile as sf

    raw_wav = output_wav.with_name("raw_24k.wav")
    ffmpeg_cmd = ["ffmpeg", "-y"]
    trimmed_in_ffmpeg = False
    if start_sec is not None or end_sec is not None:
        s_val = max(0.0, float(start_sec or 0.0))
        if end_sec is not None:
            e_val = float(end_sec)
            if e_val - s_val < 1.5:
                raise ValueError("Selected trim range is shorter than 1.5 seconds.")
            ffmpeg_cmd.extend(["-ss", f"{s_val:.3f}", "-t", f"{e_val - s_val:.3f}"])
        else:
            ffmpeg_cmd.extend(["-ss", f"{s_val:.3f}", "-t", "60"])
        trimmed_in_ffmpeg = True
    else:
        # Cap initial scan to first 90s so large video uploads extract in <1s
        ffmpeg_cmd.extend(["-t", "90"])

    ffmpeg_cmd.extend([
        "-i", str(input_media), "-vn",
        "-ac", "1", "-ar", str(TARGET_SR),
        "-af", "highpass=f=70",
        "-c:a", "pcm_s16le", str(raw_wav),
    ])
    subprocess.run(ffmpeg_cmd, check=True, capture_output=True)
    audio, sr = sf.read(raw_wav, dtype="float32")
    if audio.ndim > 1:
        audio = np.mean(audio, axis=1)
    dur = len(audio) / sr
    if dur < 1.5:
        raise ValueError("Reference audio/video must contain at least 1.5 seconds of speech.")

    if trimmed_in_ffmpeg:
        clipped, _, _ = _trim_silence(audio, sr)
    else:
        trimmed, _, _ = _trim_silence(audio, sr)
        t_dur = len(trimmed) / sr
        if t_dur > max_reference_seconds + 2:
            win = int(max_reference_seconds * sr)
            step = int(0.5 * sr)
            fl = int(0.02 * sr)
            peak_all = float(np.max(np.abs(trimmed))) + 1e-9
            best_s, best_score = 0, -1.0
            for s in range(0, max(1, len(trimmed) - win + 1), step):
                seg = trimmed[s : s + win]
                frames = seg[: (len(seg) // fl) * fl].reshape(-1, fl)
                frms = np.sqrt(np.mean(frames * frames, axis=1) + 1e-12)
                active_mask = frms > 0.04 * peak_all
                ratio = float(np.mean(active_mask))
                clip_pen = float(np.mean(np.abs(seg) > 0.98)) * 10.0
                avg_e = float(np.mean(frms[active_mask])) if np.any(active_mask) else 0.0
                score = ratio * 2.0 + min(avg_e * 3.0, 0.5) - clip_pen
                if score > best_score:
                    best_score, best_s = score, s
            sub, _, _ = _trim_silence(trimmed[best_s : best_s + win], sr)
            clipped = sub if len(sub) >= int(4.0 * sr) else trimmed[best_s : best_s + win]
        else:
            clipped = trimmed

    clipped = clipped - float(np.mean(clipped))
    rms = float(np.sqrt(np.mean(clipped * clipped) + 1e-12))
    if len(clipped) < int(1.5 * sr) or rms < 0.001:
        raise ValueError("The selected reference has too little audible speech. Choose a clear clip of the speaker.")
    gain = min(0.10 / rms, 0.85 / (float(np.max(np.abs(clipped))) + 1e-9))
    clipped = np.clip(clipped * gain, -0.99, 0.99)

    sf.write(output_wav, clipped.astype(np.float32), sr, subtype="PCM_16")
    return len(clipped) / sr


def _resample_if_needed(audio, orig_sr: int, target_sr: int):
    import numpy as np

    if orig_sr == target_sr or len(audio) == 0:
        return np.asarray(audio, dtype=np.float32)
    from math import gcd
    from scipy.signal import resample_poly

    g = gcd(orig_sr, target_sr)
    return resample_poly(np.asarray(audio, dtype=np.float32), target_sr // g, orig_sr // g).astype(np.float32)


def _room_tone(n_samples: int, seed: int = 7):
    """Subtle warm room-air floor (~ -66 dBFS) so pauses sound natural instead of dead digital zero."""
    import numpy as np

    if n_samples <= 0:
        return np.zeros(0, dtype=np.float32)
    rng = np.random.default_rng(seed)
    white = rng.normal(0.0, 1.0, n_samples).astype(np.float32)
    # 5-tap smoothing creates soft warm room air rather than bright hiss
    kernel = np.array([0.1, 0.2, 0.4, 0.2, 0.1], dtype=np.float32)
    warm = np.convolve(white, kernel, mode="same")
    rms = float(np.sqrt(np.mean(warm * warm) + 1e-12))
    return warm * (0.00045 / rms)


def _stitch_and_master(audios: list, chunks: list[ScriptChunk], sr: int):
    import numpy as np

    fade = max(1, int(sr * 0.012))
    pieces = []
    for idx, (wav, ch) in enumerate(zip(audios, chunks)):
        seg = np.asarray(wav, dtype=np.float32).copy()
        seg, _, _ = _trim_silence(seg, sr, threshold_db=-46.0, pad_ms=35)
        if len(seg) > 2 * fade:
            seg[:fade] *= np.linspace(0.0, 1.0, fade, dtype=np.float32)
            seg[-fade:] *= np.linspace(1.0, 0.0, fade, dtype=np.float32)

        # Gentle per-chunk balance clamped tightly to avoid pumping quiet trailing phrases
        rms = float(np.sqrt(np.mean(seg * seg) + 1e-12))
        if rms > 1e-5:
            gain = min(max(0.105 / rms, 0.82), 1.32)
            pk = float(np.max(np.abs(seg)))
            if pk * gain > 0.90:
                gain = 0.90 / pk
            seg *= gain

        pieces.append(seg)
        if idx < len(audios) - 1 and ch.pause_after_sec > 0:
            pieces.append(_room_tone(int(ch.pause_after_sec * sr), seed=100 + idx))

    combined = np.concatenate(pieces, axis=0)
    # Whole-track final loudness normalization & soft ceiling
    whole_rms = float(np.sqrt(np.mean(combined * combined) + 1e-12))
    if whole_rms > 1e-5:
        gain = min(0.11 / whole_rms, 2.0)
        pk = float(np.max(np.abs(combined)))
        if pk * gain > 0.92:
            gain = 0.92 / pk
        combined *= gain
    pk = float(np.max(np.abs(combined)))
    if pk > 0.93:
        combined *= 0.93 / pk
    return combined


def _sign_and_post(webhook_url: str, webhook_secret: str, body: dict) -> None:
    import httpx

    serialized = json.dumps(body).encode("utf-8")
    sig = hmac.new(webhook_secret.encode("utf-8"), serialized, hashlib.sha256).hexdigest()
    httpx.post(
        webhook_url,
        content=serialized,
        headers={"Content-Type": "application/json", "X-Worker-Signature": sig},
        timeout=30.0,
    ).raise_for_status()


def _execute_job(
    payload: dict,
    synthesize_fn: Callable[[Path, list[ScriptChunk], str, dict], tuple[list, int, str]],
    max_chars: int,
    engine_name: str,
) -> dict:
    """Shared download, audio conditioning, synthesis, mastering, upload, and webhook pipeline."""
    import httpx
    import numpy as np
    import soundfile as sf

    job_id = payload["job_id"]
    script = payload["script"]
    sources = payload.get("references") or [
        {"url": payload["ref_download_url"], "ext": payload.get("ref_ext", ".mp4")}
    ]
    ref_text_override = (payload.get("ref_text") or "").strip()
    start_sec = payload.get("start_sec")
    end_sec = payload.get("end_sec")
    wav_upload_url = payload["wav_upload_url"]
    mp3_upload_url = payload["mp3_upload_url"]
    webhook_url = payload["webhook_url"]
    webhook_secret = os.environ["WORKER_WEBHOOK_SECRET"]

    try:
        started = time.monotonic()
        scenes = compile_script(script)
        if scenes is None:
            chunks = _chunk_script(script, max_chars=max_chars)
        else:
            chunks, groups = plan_chunks(scenes, lambda text: _chunk_script(text, max_chars))
        if not chunks:
            raise ValueError("Script cannot be empty.")

        with tempfile.TemporaryDirectory() as td:
            td_path = Path(td)
            if len(sources) > 4:
                raise ValueError("Select at most four reference files.")

            source_files = []
            for index, source in enumerate(sources):
                extension = str(source.get("ext", ""))
                if not re.fullmatch(r"\.[a-zA-Z0-9]+", extension):
                    extension = ".mp4"
                raw_media = td_path / f"input_{index}{extension}"
                with httpx.stream("GET", source["url"], timeout=120.0) as response:
                    response.raise_for_status()
                    with raw_media.open("wb") as media_file:
                        for block in response.iter_bytes():
                            media_file.write(block)
                source_files.append(raw_media)

            downloaded = time.monotonic()
            ref_wav = td_path / "reference_24k.wav"
            if len(source_files) == 1:
                _prepare_reference_wav(source_files[0], ref_wav, start_sec, end_sec)
            else:
                reference_limit = 6 if engine_name == "chatterbox" else 16
                samples_per_clip = reference_limit * TARGET_SR // len(source_files)
                clips = []
                for index, source_file in enumerate(source_files):
                    part = td_path / f"reference_{index}.wav"
                    try:
                        _prepare_reference_wav(
                            source_file, part, None, None,
                            max_reference_seconds=max(2, reference_limit // len(source_files)),
                        )
                    except (ValueError, subprocess.CalledProcessError) as exc:
                        raise ValueError(f"Reference file {index + 1} needs clear, audible speech.") from exc
                    audio, _ = sf.read(part, dtype="float32")
                    clip = audio[:samples_per_clip]
                    fade = min(120, len(clip) // 2)
                    clip[:fade] *= np.linspace(0, 1, fade)
                    clip[-fade:] *= np.linspace(1, 0, fade)
                    clips.append(clip)
                sf.write(ref_wav, np.concatenate(clips), TARGET_SR, subtype="PCM_16")

            prepared = time.monotonic()
            audios, out_sr, used_ref_text = synthesize_fn(ref_wav, chunks, ref_text_override, payload)
            synthesized = time.monotonic()
            if out_sr != TARGET_SR:
                audios = [_resample_if_needed(a, out_sr, TARGET_SR) for a in audios]
                out_sr = TARGET_SR

            if scenes is None:
                final_audio = _stitch_and_master(audios, chunks, sr=out_sr)
            else:
                final_audio = render_timeline(scenes, groups, audios, chunks, out_sr, _stitch_and_master)
            out_wav = td_path / "output.wav"
            out_mp3 = td_path / "output.mp3"
            sf.write(out_wav, final_audio, out_sr, subtype="PCM_16")
            subprocess.run(
                ["ffmpeg", "-y", "-i", str(out_wav), "-codec:a", "libmp3lame", "-b:a", "192k", str(out_mp3)],
                check=True,
                capture_output=True,
            )

            encoded = time.monotonic()

            def upload(file_path: Path, upload_url: str, content_type: str) -> None:
                put_res = httpx.put(
                    upload_url,
                    content=file_path.read_bytes(),
                    headers={"Content-Type": content_type},
                    timeout=120.0,
                )
                put_res.raise_for_status()

            with ThreadPoolExecutor(max_workers=2) as uploads:
                wav_upload = uploads.submit(upload, out_wav, wav_upload_url, "audio/wav")
                mp3_upload = uploads.submit(upload, out_mp3, mp3_upload_url, "audio/mpeg")
                wav_upload.result()
                mp3_upload.result()

            uploaded = time.monotonic()
            duration_sec = round(len(final_audio) / out_sr, 2)
            _sign_and_post(
                webhook_url,
                webhook_secret,
                {
                    "job_id": job_id,
                    "status": "completed",
                    "engine": engine_name,
                    "ref_text": (used_ref_text or ref_text_override) or None,
                    "duration_sec": duration_sec,
                    "chunks_count": len(chunks),
                },
            )
            print(
                f"Voice job {job_id} ({engine_name}, {len(chunks)} chunks): "
                f"download {downloaded - started:.2f}s, reference {prepared - downloaded:.2f}s, "
                f"synthesis {synthesized - prepared:.2f}s, export {encoded - synthesized:.2f}s, "
                f"upload {uploaded - encoded:.2f}s, completion webhook {time.monotonic() - uploaded:.2f}s",
                flush=True,
            )
            return {"ok": True, "job_id": job_id, "duration_sec": duration_sec}
    except Exception as exc:
        _sign_and_post(
            webhook_url,
            webhook_secret,
            {
                "job_id": job_id,
                "status": "failed",
                "error": str(exc)[:500],
            },
        )
        return {"ok": False, "job_id": job_id, "error": str(exc)}


@app.cls(
    image=qwen_image,
    gpu="L4",
    timeout=600,
    scaledown_window=180,
    volumes={"/cache/huggingface": MODEL_CACHE_VOL},
    secrets=[modal.Secret.from_name("voiceclone-secrets")],
)
class VoiceCloneWorker:
    """Qwen3-TTS 1.7B Base + Whisper — best for Hindi, Hinglish, and exact accent cloning."""

    @modal.enter()
    def load_models(self) -> None:
        import torch
        from qwen_tts import Qwen3TTSModel

        self.tts = Qwen3TTSModel.from_pretrained(
            "Qwen/Qwen3-TTS-12Hz-1.7B-Base",
            device_map="cuda:0",
            dtype=torch.bfloat16,
        )
        self.whisper = None
        MODEL_CACHE_VOL.commit()

    def _get_whisper(self):
        if self.whisper is None:
            from faster_whisper import WhisperModel

            self.whisper = WhisperModel("large-v3-turbo", device="cuda", compute_type="float16")
            MODEL_CACHE_VOL.commit()
        return self.whisper

    def _synthesize(self, ref_wav: Path, chunks: list[ScriptChunk], ref_text_override: str, payload: dict):
        import numpy as np
        import torch

        if ref_text_override:
            ref_text = ref_text_override
        else:
            segs, _ = self._get_whisper().transcribe(str(ref_wav), beam_size=5, condition_on_previous_text=False)
            ref_text = " ".join(s.text.strip() for s in segs).strip()
            if ref_text and ref_text[-1] not in ".!?":
                ref_text += "."

        if not ref_text:
            raise ValueError("No clear speech detected in reference media.")

        raw_lang = (payload.get("language") or "English").strip()
        language = "auto" if raw_lang.lower() == "auto" else raw_lang

        raw_temp = payload.get("temperature")
        temperature = float(raw_temp) if raw_temp is not None else 0.86
        temperature = min(max(temperature, 0.55), 1.05)

        audios = []
        out_sr = TARGET_SR
        with torch.inference_mode():
            voice_prompt = self.tts.create_voice_clone_prompt(
                ref_audio=str(ref_wav),
                ref_text=ref_text,
                x_vector_only_mode=False,
            )

            batch_size = 4
            for start in range(0, len(chunks), batch_size):
                texts = [chunk.text for chunk in chunks[start : start + batch_size]]
                wavs, sr = self.tts.generate_voice_clone(
                    text=texts,
                    language=language,
                    voice_clone_prompt=voice_prompt,
                    non_streaming_mode=True,
                    temperature=temperature,
                    top_k=50,
                    top_p=0.96,
                    repetition_penalty=1.12,
                    max_new_tokens=2048,
                )
                if len(wavs) != len(texts) or any(len(wav) == 0 for wav in wavs):
                    raise RuntimeError("Qwen3-TTS did not return audio for every chunk.")
                out_sr = sr
                audios.extend(np.asarray(wav, dtype=np.float32) for wav in wavs)
        return audios, out_sr, ref_text

    @modal.method()
    def warmup(self) -> str:
        return "qwen3_tts ready"

    @modal.method()
    def process_async(self, payload: dict) -> dict:
        return _execute_job(payload, self._synthesize, max_chars=440, engine_name="qwen3_tts")


@app.cls(
    image=chatterbox_image,
    gpu="L4",
    timeout=600,
    scaledown_window=180,
    volumes={"/cache/huggingface": MODEL_CACHE_VOL},
    secrets=[modal.Secret.from_name("voiceclone-secrets")],
)
class ChatterboxWorker:
    """Resemble AI Chatterbox TTS — expressive conversational voice cloning for English."""

    @modal.enter()
    def load_models(self) -> None:
        import perth
        from chatterbox.tts import ChatterboxTTS

        if getattr(perth, "PerthImplicitWatermarker", None) is None:
            perth.PerthImplicitWatermarker = perth.DummyWatermarker

        self.model = ChatterboxTTS.from_pretrained(device="cuda")
        MODEL_CACHE_VOL.commit()

    def _synthesize(self, ref_wav: Path, chunks: list[ScriptChunk], ref_text_override: str, payload: dict):
        import numpy as np
        import torch

        raw_exag = payload.get("exaggeration")
        exaggeration = float(raw_exag) if raw_exag is not None else 0.48
        exaggeration = min(max(exaggeration, 0.15), 1.0)

        raw_cfg = payload.get("cfg_weight")
        cfg_weight = float(raw_cfg) if raw_cfg is not None else 0.45
        cfg_weight = min(max(cfg_weight, 0.2), 0.9)

        audios = []
        out_sr = int(getattr(self.model, "sr", TARGET_SR))
        with torch.inference_mode():
            # Pre-compute speaker conditionals once for all chunks in the script
            self.model.prepare_conditionals(str(ref_wav), exaggeration=exaggeration)
            for ch in chunks:
                wav = self.model.generate(
                    text=ch.text,
                    audio_prompt_path=None,
                    exaggeration=exaggeration,
                    cfg_weight=cfg_weight,
                )
                arr = wav.reshape(-1).detach().cpu().numpy().astype(np.float32)
                audios.append(arr)
        return audios, out_sr, ref_text_override

    @modal.method()
    def warmup(self) -> str:
        return "chatterbox ready"

    @modal.method()
    def process_async(self, payload: dict) -> dict:
        return _execute_job(payload, self._synthesize, max_chars=360, engine_name="chatterbox")


try:
    from fastapi import HTTPException, Request
except ImportError:  # Local non-FastAPI static parse fallback
    HTTPException = Exception  # type: ignore[misc,assignment]
    Request = object  # type: ignore[misc,assignment]


@app.function(image=qwen_image, secrets=[modal.Secret.from_name("voiceclone-secrets")])
@modal.fastapi_endpoint(method="POST")
async def enqueue_job(request: Request):
    """Authenticated HTTP endpoint called by Supabase Edge Function `start-clone-job`."""
    header_token = request.headers.get("x-worker-token")
    expected = os.environ["WORKER_AUTH_TOKEN"]
    if not header_token or not hmac.compare_digest(header_token, expected):
        raise HTTPException(status_code=401, detail="Unauthorized worker request")

    payload = await request.json()
    raw_engine = str(payload.get("engine") or "auto").strip().lower()
    lang = str(payload.get("language") or "English").strip().lower()
    if raw_engine in {"", "auto"}:
        engine = "chatterbox" if lang == "english" else "qwen3_tts"
    elif raw_engine in {"chatterbox", "qwen3_tts"}:
        engine = raw_engine
    else:
        raise HTTPException(status_code=400, detail=f"Unsupported engine '{raw_engine}'")

    worker = ChatterboxWorker() if engine == "chatterbox" else VoiceCloneWorker()
    call = await worker.process_async.spawn.aio(payload)
    return {
        "accepted": True,
        "engine": engine,
        "modal_call_id": call.object_id,
        "job_id": payload["job_id"],
    }
