"""Media ingestion, video-to-audio extraction, and smart reference clip conditioning."""

from __future__ import annotations

import shutil
import subprocess
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

import numpy as np
import soundfile as sf

TARGET_SAMPLE_RATE = 24000

VIDEO_EXTENSIONS = {".mp4", ".mov", ".mkv", ".webm", ".avi", ".m4v", ".flv", ".wmv"}
AUDIO_EXTENSIONS = {".wav", ".mp3", ".m4a", ".aac", ".ogg", ".flac", ".opus", ".wma"}


@dataclass
class ReferenceAudioInfo:
    """Metadata for a conditioned reference audio clip."""

    wav_path: Path
    duration_sec: float
    source_duration_sec: float
    clip_start_sec: float
    clip_end_sec: float
    sample_rate: int
    rms_db: float
    peak_db: float
    source_kind: str  # "video" or "audio"


def get_ffmpeg_binary() -> str:
    """Locate ffmpeg binary, falling back to static_ffmpeg or imageio_ffmpeg."""
    system_ffmpeg = shutil.which("ffmpeg")
    if system_ffmpeg:
        return system_ffmpeg

    try:
        import static_ffmpeg

        static_ffmpeg.add_paths()
        found = shutil.which("ffmpeg")
        if found:
            return found
    except Exception:
        pass

    try:
        import imageio_ffmpeg

        exe = imageio_ffmpeg.get_ffmpeg_exe()
        if exe:
            return exe
    except Exception:
        pass

    raise RuntimeError(
        "ffmpeg not found. Install ffmpeg (`brew install ffmpeg`) or ensure static-ffmpeg is installed."
    )


def detect_media_kind(path: Path) -> str:
    """Return 'video' or 'audio' based on file extension (defaults to 'audio')."""
    return "video" if path.suffix.lower() in VIDEO_EXTENSIONS else "audio"


def extract_mono_wav(
    input_path: Path,
    output_wav: Path,
    sample_rate: int = TARGET_SAMPLE_RATE,
    highpass_hz: int = 70,
    clean_noise: bool = False,
) -> Path:
    """Extract clean mono PCM WAV from any video or audio file using ffmpeg."""
    ffmpeg = get_ffmpeg_binary()
    output_wav.parent.mkdir(parents=True, exist_ok=True)

    filters = [f"highpass=f={highpass_hz}"]
    if clean_noise:
        # Gentle spectral noise suppression preserving vocal formants and accent cues
        filters.append("afftdn=nf=-25:tn=1")

    cmd = [
        ffmpeg,
        "-y",
        "-i",
        str(input_path),
        "-vn",
        "-ac",
        "1",
        "-ar",
        str(sample_rate),
        "-af",
        ",".join(filters),
        "-c:a",
        "pcm_s16le",
        str(output_wav),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        raise RuntimeError(f"ffmpeg failed extracting audio from {input_path}: {proc.stderr[-600:]}")
    return output_wav


def _trim_silence(
    audio: np.ndarray,
    sr: int,
    threshold_db: float = -38.0,
    pad_ms: int = 100,
) -> tuple[np.ndarray, int, int]:
    """Trim leading and trailing silence while preserving small onset/breath padding."""
    if len(audio) == 0:
        return audio, 0, 0

    frame_len = max(1, int(sr * 0.02))  # 20ms frames
    hop = frame_len // 2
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

    pad_samples = int(sr * pad_ms / 1000.0)
    start_idx = max(0, int(active[0] * hop) - pad_samples)
    end_idx = min(len(audio), int(active[-1] * hop + frame_len) + pad_samples)
    return audio[start_idx:end_idx], start_idx, end_idx


def _pick_best_speech_window(
    audio: np.ndarray,
    sr: int,
    target_duration: float = 10.0,
    min_duration: float = 4.0,
    max_duration: float = 13.0,
) -> tuple[int, int]:
    """Select the cleanest, most speech-dense window (~10s) from longer audio."""
    total_samples = len(audio)
    total_sec = total_samples / sr
    if total_sec <= max_duration:
        return 0, total_samples

    win_sec = min(target_duration, total_sec)
    win_samples = int(win_sec * sr)
    step_samples = max(1, int(0.5 * sr))

    # Score candidate windows by fraction of voiced 20ms frames and absence of clipping
    frame_len = int(0.02 * sr)
    global_peak = float(np.max(np.abs(audio))) + 1e-9

    best_score = -1.0
    best_start = 0

    for start in range(0, max(1, total_samples - win_samples + 1), step_samples):
        chunk = audio[start : start + win_samples]
        n_frames = len(chunk) // frame_len
        if n_frames == 0:
            continue
        frames = chunk[: n_frames * frame_len].reshape(n_frames, frame_len)
        frame_rms = np.sqrt(np.mean(frames * frames, axis=1) + 1e-12)
        active_mask = frame_rms > (0.04 * global_peak)
        speech_ratio = float(np.mean(active_mask))
        # Prefer steady conversational speech (not clipped, not silent)
        clip_ratio = float(np.mean(np.abs(chunk) > 0.98))
        avg_energy = float(np.mean(frame_rms[active_mask])) if np.any(active_mask) else 0.0
        score = speech_ratio * 2.0 + min(avg_energy * 3.0, 0.5) - clip_ratio * 10.0
        if score > best_score:
            best_score = score
            best_start = start

    best_end = min(total_samples, best_start + win_samples)
    # Trim edges of chosen window slightly so it doesn't start/end mid-silence
    sub = audio[best_start:best_end]
    trimmed, sub_s, sub_e = _trim_silence(sub, sr)
    if len(trimmed) >= int(min_duration * sr):
        return best_start + sub_s, best_start + sub_e
    return best_start, best_end


def _normalize_audio(audio: np.ndarray, target_peak: float = 0.85, target_rms: float = 0.10) -> np.ndarray:
    """Safely normalize loudness without clipping or distorting vocal timbre."""
    audio = audio.astype(np.float32)
    audio = audio - float(np.mean(audio))  # Remove DC offset
    rms = float(np.sqrt(np.mean(audio * audio) + 1e-12))
    if rms > 1e-6:
        gain = target_rms / rms
        peak = float(np.max(np.abs(audio)))
        if peak * gain > target_peak:
            gain = target_peak / peak
        audio = audio * gain
    return np.clip(audio, -0.99, 0.99)


def prepare_reference_audio(
    input_path: Path,
    output_wav: Path,
    start_sec: Optional[float] = None,
    end_sec: Optional[float] = None,
    target_duration: float = 10.0,
    clean_noise: bool = False,
) -> ReferenceAudioInfo:
    """Convert any voice/video file into a conditioned 24kHz mono reference clip."""
    input_path = Path(input_path)
    output_wav = Path(output_wav)
    if not input_path.exists():
        raise FileNotFoundError(f"Reference file not found: {input_path}")

    source_kind = detect_media_kind(input_path)
    raw_wav = output_wav.with_name(f"{output_wav.stem}_raw.wav")
    extract_mono_wav(
        input_path=input_path,
        output_wav=raw_wav,
        sample_rate=TARGET_SAMPLE_RATE,
        clean_noise=clean_noise,
    )

    audio, sr = sf.read(raw_wav, dtype="float32")
    if audio.ndim > 1:
        audio = np.mean(audio, axis=1)
    source_duration = len(audio) / sr

    if source_duration < 1.5:
        raise ValueError(
            f"Reference audio is too short ({source_duration:.2f}s). Please provide at least 3-15 seconds of clear speech."
        )

    if start_sec is not None or end_sec is not None:
        s_idx = max(0, int((start_sec or 0.0) * sr))
        e_idx = min(len(audio), int((end_sec if end_sec is not None else source_duration) * sr))
        if e_idx - s_idx < int(1.5 * sr):
            raise ValueError("Selected trim range is shorter than 1.5 seconds.")
        clipped = audio[s_idx:e_idx]
        clipped, sub_s, sub_e = _trim_silence(clipped, sr)
        clip_start_idx = s_idx + sub_s
        clip_end_idx = s_idx + sub_e
    else:
        trimmed, trim_s, trim_e = _trim_silence(audio, sr)
        win_s, win_e = _pick_best_speech_window(trimmed, sr, target_duration=target_duration)
        clipped = trimmed[win_s:win_e]
        clip_start_idx = trim_s + win_s
        clip_end_idx = trim_s + win_e

    # Clean up intermediate raw file
    if raw_wav.exists():
        raw_wav.unlink()

    if len(clipped) < int(1.5 * sr) or np.std(clipped) < 0.001:
        raise ValueError("The selected reference has too little audible speech. Choose a clear clip of the speaker.")

    conditioned = _normalize_audio(clipped)
    output_wav.parent.mkdir(parents=True, exist_ok=True)
    sf.write(output_wav, conditioned, sr, subtype="PCM_16")

    rms = float(np.sqrt(np.mean(conditioned * conditioned) + 1e-12))
    peak = float(np.max(np.abs(conditioned)) + 1e-12)
    return ReferenceAudioInfo(
        wav_path=output_wav,
        duration_sec=len(conditioned) / sr,
        source_duration_sec=source_duration,
        clip_start_sec=clip_start_idx / sr,
        clip_end_sec=clip_end_idx / sr,
        sample_rate=sr,
        rms_db=20.0 * float(np.log10(rms)),
        peak_db=20.0 * float(np.log10(peak)),
        source_kind=source_kind,
    )
