"""End-to-end Voice & Accent Cloning Agent pipeline + profile manager."""

from __future__ import annotations

import json
import re
import time
from uuid import uuid4
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Callable, Optional

import numpy as np
import soundfile as sf

from .chunker import ScriptChunk, chunk_script
from .engines import ENGINES, TARGET_SAMPLE_RATE, synthesize_chunk, synthesize_qwen_batch
from .media import ReferenceAudioInfo, get_ffmpeg_binary, prepare_reference_audio
from .script_cues import compile_script, plan_chunks, render_timeline
from .transcribe import DEFAULT_WHISPER_REPO, transcribe_reference

BASE_DIR = Path(__file__).resolve().parent.parent
PROFILES_DIR = BASE_DIR / "profiles"
OUTPUTS_DIR = BASE_DIR / "outputs"


@dataclass
class VoiceProfile:
    """Reusable conditioned voice profile extracted from a user's voice or video."""

    name: str
    slug: str
    ref_wav_path: str
    ref_text: str
    language: str
    duration_sec: float
    source_filename: str
    source_kind: str
    created_at: float


@dataclass
class CloneResult:
    """Result returned after generating a full script in the cloned voice."""

    output_wav_path: Path
    output_mp3_path: Optional[Path]
    ref_wav_path: Path
    ref_text: str
    language: str
    engine: str
    chunks_count: int
    duration_sec: float
    elapsed_sec: float
    profile_slug: Optional[str] = None


def _slugify(value: str) -> str:
    slug = re.sub(r"[^a-zA-Z0-9_-]+", "-", value.strip().lower()).strip("-")
    return slug or f"voice-{int(time.time())}"


def _room_tone(n_samples: int, seed: int = 7) -> np.ndarray:
    """Subtle warm room-air floor (~ -66 dBFS) so pauses sound natural instead of digital zero."""
    if n_samples <= 0:
        return np.zeros(0, dtype=np.float32)
    rng = np.random.default_rng(seed)
    white = rng.normal(0.0, 1.0, n_samples).astype(np.float32)
    kernel = np.array([0.1, 0.2, 0.4, 0.2, 0.1], dtype=np.float32)
    warm = np.convolve(white, kernel, mode="same")
    rms = float(np.sqrt(np.mean(warm * warm) + 1e-12))
    return warm * (0.00045 / rms)


def _stitch_chunks(
    audios: list[np.ndarray],
    chunks: list[ScriptChunk],
    sr: int,
    fade_ms: int = 14,
) -> np.ndarray:
    """Concatenate generated speech chunks with smooth micro-fades and warm room-tone pauses."""
    if not audios:
        raise ValueError("No audio chunks generated.")

    fade_samples = max(1, int(sr * fade_ms / 1000.0))
    pieces: list[np.ndarray] = []

    for idx, (wav, chunk) in enumerate(zip(audios, chunks)):
        seg = wav.astype(np.float32).copy()
        if len(seg) > 2 * fade_samples:
            seg[:fade_samples] *= np.linspace(0.0, 1.0, fade_samples, dtype=np.float32)
            seg[-fade_samples:] *= np.linspace(1.0, 0.0, fade_samples, dtype=np.float32)

        # Match chunk RMS tightly so trailing phrases don't pump unnaturally
        rms = float(np.sqrt(np.mean(seg * seg) + 1e-12))
        if rms > 1e-5:
            gain = min(max(0.105 / rms, 0.82), 1.32)
            peak = float(np.max(np.abs(seg)))
            if peak * gain > 0.90:
                gain = 0.90 / peak
            seg = seg * gain

        pieces.append(seg)
        if idx < len(audios) - 1 and chunk.pause_after_sec > 0:
            pause_samples = int(chunk.pause_after_sec * sr)
            pieces.append(_room_tone(pause_samples, seed=100 + idx))

    combined = np.concatenate(pieces, axis=0)
    whole_rms = float(np.sqrt(np.mean(combined * combined) + 1e-12))
    if whole_rms > 1e-5:
        gain = min(0.11 / whole_rms, 2.0)
        peak = float(np.max(np.abs(combined)))
        if peak * gain > 0.92:
            gain = 0.92 / peak
        combined = combined * gain
    peak = float(np.max(np.abs(combined)))
    if peak > 0.93:
        combined = combined * (0.93 / peak)
    return combined


def _export_mp3(wav_path: Path, mp3_path: Path) -> Optional[Path]:
    import subprocess

    ffmpeg = get_ffmpeg_binary()
    proc = subprocess.run(
        [ffmpeg, "-y", "-i", str(wav_path), "-codec:a", "libmp3lame", "-b:a", "192k", str(mp3_path)],
        capture_output=True,
        text=True,
    )
    return mp3_path if proc.returncode == 0 else None


def save_voice_profile(
    name: str,
    source_media_path: Path,
    ref_text: Optional[str] = None,
    language: Optional[str] = None,
    start_sec: Optional[float] = None,
    end_sec: Optional[float] = None,
    clean_noise: bool = False,
    whisper_model: str = DEFAULT_WHISPER_REPO,
) -> VoiceProfile:
    """Ingest a voice/video file, extract the cleanest speech window, transcribe it, and save a profile."""
    PROFILES_DIR.mkdir(parents=True, exist_ok=True)
    slug = _slugify(name)
    profile_dir = PROFILES_DIR / slug
    profile_dir.mkdir(parents=True, exist_ok=True)

    ref_wav = profile_dir / "reference.wav"
    info: ReferenceAudioInfo = prepare_reference_audio(
        input_path=source_media_path,
        output_wav=ref_wav,
        start_sec=start_sec,
        end_sec=end_sec,
        clean_noise=clean_noise,
    )

    if ref_text and ref_text.strip():
        transcript = ref_text.strip()
        detected_lang = language or "en"
    else:
        transcript, detected_lang = transcribe_reference(
            audio_path=ref_wav,
            model_repo=whisper_model,
            language=language,
        )

    profile = VoiceProfile(
        name=name.strip(),
        slug=slug,
        ref_wav_path=str(ref_wav),
        ref_text=transcript,
        language=detected_lang,
        duration_sec=round(info.duration_sec, 2),
        source_filename=Path(source_media_path).name,
        source_kind=info.source_kind,
        created_at=time.time(),
    )
    (profile_dir / "profile.json").write_text(json.dumps(asdict(profile), indent=2))
    return profile


def list_voice_profiles() -> list[VoiceProfile]:
    """List all saved voice profiles."""
    if not PROFILES_DIR.exists():
        return []
    profiles: list[VoiceProfile] = []
    for meta_file in sorted(PROFILES_DIR.glob("*/profile.json")):
        try:
            data = json.loads(meta_file.read_text())
            if Path(data["ref_wav_path"]).exists():
                profiles.append(VoiceProfile(**data))
        except Exception:
            continue
    return sorted(profiles, key=lambda p: p.created_at, reverse=True)


def load_voice_profile(slug: str) -> VoiceProfile:
    meta_file = PROFILES_DIR / slug / "profile.json"
    if not meta_file.exists():
        raise FileNotFoundError(f"Voice profile '{slug}' not found.")
    return VoiceProfile(**json.loads(meta_file.read_text()))


def clone_script(
    script: str,
    ref_media_path: Optional[Path] = None,
    profile_slug: Optional[str] = None,
    save_profile_name: Optional[str] = None,
    ref_text: Optional[str] = None,
    engine: str = "qwen3_tts",
    language: str = "auto",
    speed: float = 1.0,
    steps: int = 16,
    cfg_strength: float = 2.0,
    exaggeration: float = 0.25,
    seed: Optional[int] = None,
    start_sec: Optional[float] = None,
    end_sec: Optional[float] = None,
    clean_noise: bool = False,
    output_path: Optional[Path] = None,
    export_mp3: bool = True,
    progress_cb: Optional[Callable[[str, float], None]] = None,
) -> CloneResult:
    """Run the full Voice & Accent Cloning Agent pipeline on a script."""
    t0 = time.time()

    if engine not in ENGINES:
        raise ValueError(f"Unknown engine '{engine}'. Choose from: {list(ENGINES)}")

    scenes = compile_script(script)
    if scenes is None:
        chunks = chunk_script(script)
    else:
        chunks, groups = plan_chunks(scenes, chunk_script)
    if not chunks:
        raise ValueError("Script is empty.")

    def notify(msg: str, pct: float) -> None:
        if progress_cb:
            progress_cb(msg, pct)

    OUTPUTS_DIR.mkdir(parents=True, exist_ok=True)
    stamp = f"{time.strftime('%Y%m%d_%H%M%S')}_{uuid4().hex[:8]}"

    # 1. Resolve reference audio & verbatim transcript
    resolved_profile_slug: Optional[str] = profile_slug
    if profile_slug:
        notify("Loading saved voice profile...", 0.05)
        prof = load_voice_profile(profile_slug)
        ref_wav = Path(prof.ref_wav_path)
        transcript = ref_text.strip() if (ref_text and ref_text.strip()) else prof.ref_text
        detected_lang = language if language not in {"", "auto"} else prof.language
    elif ref_media_path is not None:
        if save_profile_name and save_profile_name.strip():
            notify("Extracting & conditioning voice profile from media...", 0.08)
            prof = save_voice_profile(
                name=save_profile_name.strip(),
                source_media_path=ref_media_path,
                ref_text=ref_text,
                start_sec=start_sec,
                end_sec=end_sec,
                clean_noise=clean_noise,
            )
            ref_wav = Path(prof.ref_wav_path)
            transcript = prof.ref_text
            detected_lang = prof.language
            resolved_profile_slug = prof.slug
        else:
            notify("Extracting & conditioning reference clip from media...", 0.08)
            tmp_ref = OUTPUTS_DIR / f"ref_{stamp}.wav"
            prepare_reference_audio(
                input_path=ref_media_path,
                output_wav=tmp_ref,
                start_sec=start_sec,
                end_sec=end_sec,
                clean_noise=clean_noise,
            )
            ref_wav = tmp_ref
            if ref_text and ref_text.strip():
                transcript = ref_text.strip()
                detected_lang = language if language not in {"", "auto"} else "en"
            else:
                notify("Auto-transcribing reference speech verbatim...", 0.18)
                transcript, detected_lang = transcribe_reference(
                    audio_path=ref_wav,
                )
    else:
        raise ValueError("Provide either `ref_media_path` (voice/video) or `profile_slug`.")

    if not transcript and ENGINES[engine].requires_ref_text:
        raise RuntimeError(
            "Could not detect speech in reference audio. Please provide a clearer clip or enter `ref_text` manually."
        )

    # 2. Synthesize each chunk
    generated_audios: list[np.ndarray] = []
    total = len(chunks)
    synthesis_language = detected_lang if language == "auto" else language
    batch_size = 4 if engine in {"qwen3_tts", "qwen3_tts_fast"} and speed == 1.0 else 1
    for idx in range(0, total, batch_size):
        pct = 0.25 + 0.65 * (idx / total)
        group = chunks[idx : idx + batch_size]
        if len(group) > 1:
            notify(f"Synthesizing chunks {idx + 1}–{idx + len(group)}/{total} ({engine})...", pct)
            generated_audios.extend(synthesize_qwen_batch(
                engine, [chunk.text for chunk in group], ref_wav, transcript, synthesis_language,
            ))
            continue

        notify(f"Synthesizing chunk {idx + 1}/{total} ({engine})...", pct)
        wav, _ = synthesize_chunk(
            engine_id=engine,
            text=group[0].text,
            ref_audio_path=ref_wav,
            ref_text=transcript,
            speed=speed,
            steps=steps,
            cfg_strength=cfg_strength,
            seed=seed,
            language=synthesis_language,
            exaggeration=exaggeration,
        )
        generated_audios.append(wav)

    # 3. Stitch chunks with natural pauses and smooth fades
    notify("Stitching & mastering final audio...", 0.92)
    if scenes is None:
        final_audio = _stitch_chunks(generated_audios, chunks, sr=TARGET_SAMPLE_RATE)
    else:
        final_audio = render_timeline(
            scenes, groups, generated_audios, chunks, TARGET_SAMPLE_RATE,
            _stitch_chunks, get_ffmpeg_binary(),
        )

    if output_path is None:
        output_wav = OUTPUTS_DIR / f"cloned_{engine}_{stamp}.wav"
    else:
        output_wav = Path(output_path)
        output_wav.parent.mkdir(parents=True, exist_ok=True)

    sf.write(output_wav, final_audio, TARGET_SAMPLE_RATE, subtype="PCM_16")

    mp3_path: Optional[Path] = None
    if export_mp3:
        mp3_path = _export_mp3(output_wav, output_wav.with_suffix(".mp3"))

    notify("Done!", 1.0)
    return CloneResult(
        output_wav_path=output_wav,
        output_mp3_path=mp3_path,
        ref_wav_path=ref_wav,
        ref_text=transcript,
        language=detected_lang,
        engine=engine,
        chunks_count=total,
        duration_sec=round(len(final_audio) / TARGET_SAMPLE_RATE, 2),
        elapsed_sec=round(time.time() - t0, 2),
        profile_slug=resolved_profile_slug,
    )
