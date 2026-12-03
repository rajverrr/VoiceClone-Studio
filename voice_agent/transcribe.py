"""Local MLX Whisper transcription for exact verbatim reference transcripts."""

from __future__ import annotations

from pathlib import Path
from typing import Optional

from .media import get_ffmpeg_binary

DEFAULT_WHISPER_REPO = "mlx-community/whisper-large-v3-turbo-q4"


def transcribe_reference(
    audio_path: Path,
    model_repo: str = DEFAULT_WHISPER_REPO,
    language: Optional[str] = None,
) -> tuple[str, str]:
    """Transcribe a conditioned reference audio clip verbatim.

    Returns (transcript_text, detected_language).
    """
    import mlx_whisper

    get_ffmpeg_binary()  # Ensure static_ffmpeg is on PATH for mlx_whisper

    kwargs = {
        "path_or_hf_repo": model_repo,
        "condition_on_previous_text": False,
        "temperature": 0.0,
    }
    if language and language.lower() not in {"auto", ""}:
        kwargs["language"] = language

    result = mlx_whisper.transcribe(str(audio_path), **kwargs)
    text = (result.get("text") or "").strip()
    detected_lang = (result.get("language") or "en").strip()
    # Ensure clean trailing punctuation so flow-matching alignment knows sentence ends
    if text and text[-1] not in ".!?":
        text = text + "."
    return text, detected_lang
