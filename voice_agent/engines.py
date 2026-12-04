"""Free local Apple Silicon MLX voice cloning engine backends."""

from __future__ import annotations

import threading
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable, Optional

import numpy as np
import soundfile as sf

TARGET_SAMPLE_RATE = 24000


@dataclass(frozen=True)
class EngineSpec:
    id: str
    label: str
    model_id: str
    description: str
    requires_ref_text: bool = True


ENGINES: dict[str, EngineSpec] = {
    "qwen3_tts": EngineSpec(
        id="qwen3_tts",
        label="Qwen3-TTS 1.7B Base (Natural Human Voice & Accent)",
        model_id="mlx-community/Qwen3-TTS-12Hz-1.7B-Base-8bit",
        description="Recommended: natural human rhythm, intonation, and accent preservation in ICL mode.",
        requires_ref_text=True,
    ),
    "chatterbox": EngineSpec(
        id="chatterbox",
        label="Chatterbox TTS (Expressive Conversational)",
        model_id="mlx-community/Chatterbox-TTS-8bit",
        description="Llama-based expressive voice cloning with dynamic emotional emphasis.",
        requires_ref_text=False,
    ),
    "f5_tts": EngineSpec(
        id="f5_tts",
        label="F5-TTS MLX (Raw Acoustic Flow-Match)",
        model_id="lucasnewman/f5-tts-mlx",
        description="Flow-matching voice cloning that closely mirrors raw reference cadence.",
        requires_ref_text=True,
    ),
    "qwen3_tts_fast": EngineSpec(
        id="qwen3_tts_fast",
        label="Qwen3-TTS 0.6B Base (Lightweight & Fast)",
        model_id="mlx-community/Qwen3-TTS-12Hz-0.6B-Base-8bit",
        description="Faster, lower-memory variant of Qwen3-TTS Base voice cloning.",
        requires_ref_text=True,
    ),
}

_MODEL_CACHE: dict[str, Any] = {}
_CACHE_LOCK = threading.Lock()
_F5_SHIM_APPLIED = False


def _ensure_f5_mlx_compat() -> None:
    """Bridge mlx>=0.32 strict integer shape check for f5-tts-mlx."""
    global _F5_SHIM_APPLIED
    if _F5_SHIM_APPLIED:
        return
    import mlx.core as mx

    orig_normal = mx.random.normal

    def _safe_normal(shape=(), *args, **kwargs):
        if isinstance(shape, (tuple, list)):
            shape = tuple(int(s.item()) if hasattr(s, "item") else int(s) for s in shape)
        return orig_normal(shape, *args, **kwargs)

    mx.random.normal = _safe_normal
    _F5_SHIM_APPLIED = True


def _get_cached_model(cache_key: str, loader: Callable[[], Any]) -> Any:
    with _CACHE_LOCK:
        if cache_key not in _MODEL_CACHE:
            _MODEL_CACHE[cache_key] = loader()
        return _MODEL_CACHE[cache_key]


def _trim_chunk_edges(audio: np.ndarray, sr: int, threshold_db: float = -45.0, pad_ms: int = 40) -> np.ndarray:
    """Trim leading/trailing silence artifacts from a generated chunk."""
    if len(audio) < int(sr * 0.1):
        return audio
    peak = float(np.max(np.abs(audio))) + 1e-12
    thresh = peak * (10.0 ** (threshold_db / 20.0))
    active = np.where(np.abs(audio) > thresh)[0]
    if len(active) == 0:
        return audio
    pad = int(sr * pad_ms / 1000.0)
    start = max(0, int(active[0]) - pad)
    end = min(len(audio), int(active[-1]) + pad)
    return audio[start:end]


def _resample_linear(audio: np.ndarray, orig_sr: int, target_sr: int) -> np.ndarray:
    if orig_sr == target_sr or len(audio) == 0:
        return audio.astype(np.float32)
    from scipy.signal import resample_poly
    from math import gcd

    g = gcd(orig_sr, target_sr)
    return resample_poly(audio, target_sr // g, orig_sr // g).astype(np.float32)


def synthesize_chunk(
    engine_id: str,
    text: str,
    ref_audio_path: Path,
    ref_text: str,
    speed: float = 1.0,
    steps: int = 16,
    cfg_strength: float = 2.0,
    seed: Optional[int] = None,
    language: str = "auto",
    exaggeration: float = 0.25,
) -> tuple[np.ndarray, int]:
    """Synthesize one text chunk in the reference voice and accent."""
    if engine_id not in ENGINES:
        raise ValueError(f"Unknown engine '{engine_id}'. Available: {list(ENGINES)}")

    spec = ENGINES[engine_id]

    if engine_id == "f5_tts":
        return _synth_f5_tts(
            model_id=spec.model_id,
            text=text,
            ref_audio_path=ref_audio_path,
            ref_text=ref_text,
            speed=speed,
            steps=steps,
            cfg_strength=cfg_strength,
            seed=seed,
        )

    if engine_id in {"qwen3_tts", "qwen3_tts_fast"}:
        return _synth_qwen3_tts(
            model_id=spec.model_id,
            text=text,
            ref_audio_path=ref_audio_path,
            ref_text=ref_text,
            language=language,
            speed=speed,
        )

    if engine_id == "chatterbox":
        return _synth_chatterbox(
            model_id=spec.model_id,
            text=text,
            ref_audio_path=ref_audio_path,
            speed=speed,
            exaggeration=exaggeration,
        )

    raise ValueError(f"Unhandled engine: {engine_id}")


def _synth_f5_tts(
    model_id: str,
    text: str,
    ref_audio_path: Path,
    ref_text: str,
    speed: float,
    steps: int,
    cfg_strength: float,
    seed: Optional[int],
) -> tuple[np.ndarray, int]:
    import mlx.core as mx
    from f5_tts_mlx.cfm import F5TTS
    from f5_tts_mlx.generate import FRAMES_PER_SEC, estimated_duration
    from f5_tts_mlx.utils import convert_char_to_pinyin

    _ensure_f5_mlx_compat()

    f5tts: F5TTS = _get_cached_model(
        f"f5:{model_id}",
        lambda: F5TTS.from_pretrained(model_id),
    )

    ref_np, sr = sf.read(ref_audio_path, dtype="float32")
    if ref_np.ndim > 1:
        ref_np = np.mean(ref_np, axis=1)
    if sr != TARGET_SAMPLE_RATE:
        ref_np = _resample_linear(ref_np, sr, TARGET_SAMPLE_RATE)

    ref_mx = mx.array(ref_np)
    rms = mx.sqrt(mx.mean(mx.square(ref_mx)))
    if float(rms) < 0.1 and float(rms) > 1e-6:
        ref_mx = ref_mx * (0.1 / rms)

    ref_clean = ref_text.strip()
    if ref_clean and ref_clean[-1] not in ".!?":
        ref_clean += "."

    chunk_clean = text.strip()
    est_sec = estimated_duration(ref_mx, ref_clean, chunk_clean, speed=speed)
    dur_frames = int(est_sec * FRAMES_PER_SEC)
    combined_text = convert_char_to_pinyin([f"{ref_clean} {chunk_clean}"])

    wave, _ = f5tts.sample(
        mx.expand_dims(ref_mx, axis=0),
        text=combined_text,
        duration=dur_frames,
        steps=steps,
        method="rk4",
        speed=speed,
        cfg_strength=cfg_strength,
        sway_sampling_coef=-1.0,
        seed=seed,
    )
    wave = wave[ref_mx.shape[0] :]
    mx.eval(wave)
    out = np.array(wave, dtype=np.float32)
    out = _trim_chunk_edges(out, TARGET_SAMPLE_RATE)
    return out, TARGET_SAMPLE_RATE


def _synth_qwen3_tts(
    model_id: str,
    text: str,
    ref_audio_path: Path,
    ref_text: str,
    language: str,
    speed: float,
) -> tuple[np.ndarray, int]:
    import mlx.core as mx
    model = _load_qwen_model(model_id)

    segments: list[np.ndarray] = []
    sr = getattr(model, "sample_rate", TARGET_SAMPLE_RATE)

    for res in model.generate(
        text=text.strip(),
        speed=speed,
        split_pattern="",
        **_qwen_options(ref_audio_path, ref_text, language),
    ):
        mx.eval(res.audio)
        sr = res.sample_rate
        segments.append(np.array(res.audio, dtype=np.float32))

    if not segments:
        raise RuntimeError("Qwen3-TTS returned empty audio for chunk.")
    out = np.concatenate(segments, axis=0)
    if sr != TARGET_SAMPLE_RATE:
        out = _resample_linear(out, sr, TARGET_SAMPLE_RATE)
    out = _trim_chunk_edges(out, TARGET_SAMPLE_RATE)
    return out, TARGET_SAMPLE_RATE


def _load_qwen_model(model_id: str) -> Any:
    from mlx_audio.tts.utils import load_model

    return _get_cached_model(f"mlx:{model_id}", lambda: load_model(model_id))


def _qwen_options(ref_audio_path: Path, ref_text: str, language: str) -> dict[str, Any]:
    languages = {"en": "English", "english": "English", "hi": "Hindi", "hindi": "Hindi", "auto": "auto"}
    return {
        "ref_audio": str(ref_audio_path),
        "ref_text": ref_text.strip(),
        "lang_code": languages.get(language.lower(), language) if language else "auto",
        "temperature": 0.88,
        "top_k": 50,
        "top_p": 0.98,
        "repetition_penalty": 1.18,
        "verbose": False,
    }


def synthesize_qwen_batch(
    engine_id: str,
    texts: list[str],
    ref_audio_path: Path,
    ref_text: str,
    language: str,
) -> list[np.ndarray]:
    """Generate a small group of chunks together, returning audio in script order."""
    model_id = ENGINES[engine_id].model_id
    model = _load_qwen_model(model_id)
    audios: dict[int, np.ndarray] = {}
    batch_generate = getattr(model, "batch_generate", None)
    if len(texts) > 1 and callable(batch_generate):
        for result in batch_generate(
            texts=[text.strip() for text in texts],
            **_qwen_options(ref_audio_path, ref_text, language),
        ):
            audio = np.array(result.audio, dtype=np.float32)
            if audio.size:
                audio = _resample_linear(audio, result.sample_rate, TARGET_SAMPLE_RATE)
                audios[result.sequence_idx] = _trim_chunk_edges(audio, TARGET_SAMPLE_RATE)

    # Older MLX Audio versions and batches that emit no audio for an item use
    # the same single-chunk path as a one-chunk script.
    for idx, text in enumerate(texts):
        if idx not in audios:
            audios[idx], _ = _synth_qwen3_tts(model_id, text, ref_audio_path, ref_text, language, 1.0)
    return [audios[idx] for idx in range(len(texts))]


def _synth_chatterbox(
    model_id: str,
    text: str,
    ref_audio_path: Path,
    speed: float,
    exaggeration: float,
) -> tuple[np.ndarray, int]:
    import mlx.core as mx
    from mlx_audio.tts.utils import load_model

    model = _get_cached_model(f"mlx:{model_id}", lambda: load_model(model_id))

    segments: list[np.ndarray] = []
    sr = getattr(model, "sample_rate", TARGET_SAMPLE_RATE)

    for res in model.generate(
        text=text.strip(),
        ref_audio=str(ref_audio_path),
        speed=speed,
        exaggeration=exaggeration,
        cfg_weight=0.5,
        temperature=0.75,
        verbose=False,
    ):
        mx.eval(res.audio)
        sr = res.sample_rate
        segments.append(np.array(res.audio, dtype=np.float32))

    if not segments:
        raise RuntimeError("Chatterbox returned empty audio for chunk.")
    out = np.concatenate(segments, axis=0)
    if sr != TARGET_SAMPLE_RATE:
        out = _resample_linear(out, sr, TARGET_SAMPLE_RATE)
    out = _trim_chunk_edges(out, TARGET_SAMPLE_RATE)
    return out, TARGET_SAMPLE_RATE
