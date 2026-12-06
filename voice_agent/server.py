"""FastAPI server for the local Voice & Accent Clone Studio."""

from __future__ import annotations

import shutil
import threading
import time
import uuid
from dataclasses import asdict
from pathlib import Path
from typing import Any, Optional

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles

from .engines import ENGINES
from .media import prepare_reference_audio
from .pipeline import (
    BASE_DIR,
    OUTPUTS_DIR,
    PROFILES_DIR,
    clone_script,
    list_voice_profiles,
    save_voice_profile,
)
from .script_planner import interpret_script, preview_script
from .transcribe import transcribe_reference

WEB_DIR = BASE_DIR / "web"
UPLOADS_DIR = BASE_DIR / "uploads"

app = FastAPI(title="Voice & Accent Clone Agent", version="0.1.0")

OUTPUTS_DIR.mkdir(parents=True, exist_ok=True)
PROFILES_DIR.mkdir(parents=True, exist_ok=True)
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)

app.mount("/outputs", StaticFiles(directory=str(OUTPUTS_DIR)), name="outputs")
app.mount("/profiles", StaticFiles(directory=str(PROFILES_DIR)), name="profiles")

_JOBS: dict[str, dict[str, Any]] = {}
_JOBS_LOCK = threading.Lock()


def _save_upload(upload: UploadFile) -> Path:
    suffix = Path(upload.filename or "media.wav").suffix or ".wav"
    dest = UPLOADS_DIR / f"upload_{int(time.time())}_{uuid.uuid4().hex[:8]}{suffix}"
    with dest.open("wb") as f:
        shutil.copyfileobj(upload.file, f)
    return dest


def _to_web_path(path: Path) -> str:
    resolved = path.resolve()
    if resolved.is_relative_to(OUTPUTS_DIR.resolve()):
        return "/outputs/" + resolved.relative_to(OUTPUTS_DIR.resolve()).as_posix()
    if resolved.is_relative_to(PROFILES_DIR.resolve()):
        return "/profiles/" + resolved.relative_to(PROFILES_DIR.resolve()).as_posix()
    return str(resolved)


@app.get("/", response_class=HTMLResponse)
def index() -> HTMLResponse:
    html_file = WEB_DIR / "index.html"
    if not html_file.exists():
        raise HTTPException(status_code=404, detail="Studio UI not found.")
    return HTMLResponse(html_file.read_text(encoding="utf-8"))


@app.get("/api/engines")
def api_engines() -> list[dict[str, Any]]:
    return [asdict(spec) for spec in ENGINES.values()]


@app.get("/api/profiles")
def api_profiles() -> list[dict[str, Any]]:
    items = []
    for p in list_voice_profiles():
        d = asdict(p)
        d["ref_wav_url"] = _to_web_path(Path(p.ref_wav_path))
        items.append(d)
    return items


@app.delete("/api/profiles/{slug}")
def api_delete_profile(slug: str) -> dict[str, str]:
    target = PROFILES_DIR / slug
    if not target.exists():
        raise HTTPException(status_code=404, detail="Profile not found.")
    shutil.rmtree(target)
    return {"status": "deleted", "slug": slug}


@app.post("/api/prepare-reference")
async def api_prepare_reference(
    media: UploadFile = File(...),
    profile_name: Optional[str] = Form(None),
    language: str = Form("auto"),
    start_sec: Optional[float] = Form(None),
    end_sec: Optional[float] = Form(None),
    clean_noise: bool = Form(False),
) -> dict[str, Any]:
    """Extract reference clip from audio/video and auto-transcribe verbatim."""
    upload_path = _save_upload(media)
    try:
        if profile_name and profile_name.strip():
            prof = save_voice_profile(
                name=profile_name.strip(),
                source_media_path=upload_path,
                language=None if language == "auto" else language,
                start_sec=start_sec,
                end_sec=end_sec,
                clean_noise=clean_noise,
            )
            return {
                "profile_slug": prof.slug,
                "ref_wav_url": _to_web_path(Path(prof.ref_wav_path)),
                "ref_wav_path": prof.ref_wav_path,
                "ref_text": prof.ref_text,
                "language": prof.language,
                "duration_sec": prof.duration_sec,
                "source_kind": prof.source_kind,
            }

        stamp = f"{int(time.time())}_{uuid.uuid4().hex[:6]}"
        ref_wav = OUTPUTS_DIR / f"prepared_ref_{stamp}.wav"
        info = prepare_reference_audio(
            input_path=upload_path,
            output_wav=ref_wav,
            start_sec=start_sec,
            end_sec=end_sec,
            clean_noise=clean_noise,
        )
        transcript, detected_lang = transcribe_reference(
            audio_path=ref_wav,
            language=None if language == "auto" else language,
        )
        return {
            "profile_slug": None,
            "ref_wav_url": _to_web_path(ref_wav),
            "ref_wav_path": str(ref_wav),
            "ref_text": transcript,
            "language": detected_lang,
            "duration_sec": round(info.duration_sec, 2),
            "source_kind": info.source_kind,
        }
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    finally:
        if upload_path.exists():
            upload_path.unlink(missing_ok=True)


@app.post("/api/script-plan")
def api_script_plan(script: str = Form(...)) -> dict:
    """Preview how the local planner interprets the draft."""
    try:
        prepared = interpret_script(script)
        return {"script": prepared, "preview": preview_script(prepared)}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@app.post("/api/clone")
async def api_clone(
    script: str = Form(...),
    engine: str = Form("qwen3_tts"),
    language: str = Form("auto"),
    speed: float = Form(1.0),
    steps: int = Form(16),
    cfg_strength: float = Form(2.0),
    exaggeration: float = Form(0.25),
    clean_noise: bool = Form(False),
    ref_text: Optional[str] = Form(None),
    profile_slug: Optional[str] = Form(None),
    save_profile_name: Optional[str] = Form(None),
    prepared_ref_path: Optional[str] = Form(None),
    start_sec: Optional[float] = Form(None),
    end_sec: Optional[float] = Form(None),
    media: Optional[UploadFile] = File(None),
) -> dict[str, str]:
    """Launch an async voice-cloning job and return a job_id for progress polling."""
    if not script.strip():
        raise HTTPException(status_code=400, detail="Script cannot be empty.")

    upload_path: Optional[Path] = None
    if media is not None and media.filename:
        upload_path = _save_upload(media)
    elif prepared_ref_path:
        cand = Path(prepared_ref_path)
        if cand.exists():
            upload_path = cand

    if not profile_slug and upload_path is None:
        raise HTTPException(
            status_code=400,
            detail="Please upload a reference voice/video file or choose a saved voice profile.",
        )

    job_id = uuid.uuid4().hex[:12]
    with _JOBS_LOCK:
        _JOBS[job_id] = {
            "job_id": job_id,
            "status": "running",
            "message": "Starting voice cloning pipeline...",
            "progress": 0.02,
            "result": None,
            "error": None,
        }

    def run_job() -> None:
        def on_progress(msg: str, pct: float) -> None:
            with _JOBS_LOCK:
                _JOBS[job_id]["message"] = msg
                _JOBS[job_id]["progress"] = round(pct, 3)

        try:
            res = clone_script(
                script=script,
                ref_media_path=upload_path,
                profile_slug=profile_slug or None,
                save_profile_name=save_profile_name or None,
                ref_text=ref_text,
                engine=engine,
                language=language,
                speed=speed,
                steps=steps,
                cfg_strength=cfg_strength,
                exaggeration=exaggeration,
                start_sec=start_sec,
                end_sec=end_sec,
                clean_noise=clean_noise,
                progress_cb=on_progress,
            )
            payload = {
                "output_wav_url": _to_web_path(res.output_wav_path),
                "output_mp3_url": _to_web_path(res.output_mp3_path) if res.output_mp3_path else None,
                "ref_wav_url": _to_web_path(res.ref_wav_path),
                "ref_text": res.ref_text,
                "language": res.language,
                "engine": res.engine,
                "chunks_count": res.chunks_count,
                "duration_sec": res.duration_sec,
                "elapsed_sec": res.elapsed_sec,
                "profile_slug": res.profile_slug,
            }
            with _JOBS_LOCK:
                _JOBS[job_id]["status"] = "completed"
                _JOBS[job_id]["progress"] = 1.0
                _JOBS[job_id]["message"] = "Voice cloning complete!"
                _JOBS[job_id]["result"] = payload
        except Exception as exc:
            with _JOBS_LOCK:
                _JOBS[job_id]["status"] = "failed"
                _JOBS[job_id]["error"] = str(exc)
                _JOBS[job_id]["message"] = f"Failed: {exc}"
        finally:
            if upload_path and upload_path.parent == UPLOADS_DIR and upload_path.exists():
                upload_path.unlink(missing_ok=True)

    threading.Thread(target=run_job, daemon=True).start()
    return {"job_id": job_id}


@app.get("/api/jobs/{job_id}")
def api_job_status(job_id: str) -> dict[str, Any]:
    with _JOBS_LOCK:
        job = _JOBS.get(job_id)
        if not job:
            raise HTTPException(status_code=404, detail="Job not found.")
        return dict(job)
