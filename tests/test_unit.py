"""Unit and API tests for the Voice & Accent Clone Agent."""

from __future__ import annotations

import subprocess
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import pytest
import soundfile as sf
from fastapi.testclient import TestClient

from voice_agent import engines
from voice_agent.chunker import chunk_script
from voice_agent.media import get_ffmpeg_binary, prepare_reference_audio
from voice_agent.server import app


def test_silent_reference_is_rejected(tmp_path: Path) -> None:
    source = tmp_path / "silent.wav"
    output = tmp_path / "reference.wav"
    sf.write(source, np.zeros(3 * 24000, dtype=np.float32), 24000)

    with pytest.raises(ValueError, match="too little audible speech"):
        prepare_reference_audio(source, output)

    assert not output.exists()


def test_qwen_batch_preserves_order_and_retries_missing_chunk(monkeypatch) -> None:
    def batch_generate(*, texts, **options):
        assert texts == ["First.", "Second.", "Third."]
        assert options["ref_text"] == "Reference."
        for idx in (2, 0):
            yield SimpleNamespace(
                sequence_idx=idx,
                audio=np.array([idx + 1], dtype=np.float32),
                sample_rate=24000,
            )

    def synthesize_one(model_id, text, ref_audio_path, ref_text, language, speed):
        assert text == "Second."
        return np.array([2], dtype=np.float32), 24000

    monkeypatch.setattr(engines, "_load_qwen_model", lambda _: SimpleNamespace(batch_generate=batch_generate))
    monkeypatch.setattr(engines, "_synth_qwen3_tts", synthesize_one)

    audios = engines.synthesize_qwen_batch(
        "qwen3_tts", ["First.", "Second.", "Third."], Path("reference.wav"), "Reference.", "en",
    )

    assert [audio.tolist() for audio in audios] == [[1.0], [2.0], [3.0]]


def test_chunk_script_preserves_unpunctuated_tail_and_abbreviations() -> None:
    script = (
        "Dr. Sharma met Mr. Patel at 10 a.m. in New Delhi.\n\n"
        "This is a second paragraph without terminal punctuation"
    )
    chunks = chunk_script(script, max_chars=120)
    assert len(chunks) == 2
    assert "Dr. Sharma" in chunks[0].text
    assert chunks[0].pause_after_sec >= 0.4
    assert chunks[1].text.endswith("punctuation.")
    assert chunks[1].pause_after_sec == 0.0


def test_chunk_script_splits_very_long_sentence() -> None:
    long_sent = (
        "First clause is reasonably clear, second clause keeps talking for a while, "
        "third clause continues the thought smoothly, fourth clause wraps up the idea."
    )
    chunks = chunk_script(long_sent, max_chars=75)
    assert len(chunks) >= 2
    assert all(len(c.text) <= 75 for c in chunks)


def test_video_to_reference_wav_extraction(tmp_path: Path) -> None:
    # Synthesize a 5s speech-like tone WAV and mux into an MP4 video
    sr = 16000
    t = np.linspace(0, 5.0, sr * 5, endpoint=False, dtype=np.float32)
    sig = 0.25 * np.sin(2 * np.pi * 220 * t) * (np.sin(2 * np.pi * 2.5 * t) > -0.3)
    raw_wav = tmp_path / "speech.wav"
    sf.write(raw_wav, sig, sr)

    mp4_path = tmp_path / "sample_video.mp4"
    ffmpeg = get_ffmpeg_binary()
    proc = subprocess.run(
        [
            ffmpeg,
            "-y",
            "-f",
            "lavfi",
            "-i",
            "color=c=black:s=320x240:d=5",
            "-i",
            str(raw_wav),
            "-shortest",
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            str(mp4_path),
        ],
        capture_output=True,
        text=True,
    )
    assert proc.returncode == 0, proc.stderr

    out_wav = tmp_path / "ref_24k.wav"
    info = prepare_reference_audio(mp4_path, out_wav)
    assert info.source_kind == "video"
    assert info.sample_rate == 24000
    assert 1.5 <= info.duration_sec <= 5.5
    data, read_sr = sf.read(out_wav)
    assert read_sr == 24000
    assert data.ndim == 1
    assert float(np.max(np.abs(data))) > 0.1


def test_fastapi_routes() -> None:
    client = TestClient(app)
    r_home = client.get("/")
    assert r_home.status_code == 200
    assert "Voice &amp; Accent Clone Agent" in r_home.text

    r_eng = client.get("/api/engines")
    assert r_eng.status_code == 200
    ids = {e["id"] for e in r_eng.json()}
    assert {"f5_tts", "qwen3_tts", "qwen3_tts_fast", "chatterbox"}.issubset(ids)

    r_prof = client.get("/api/profiles")
    assert r_prof.status_code == 200
    assert isinstance(r_prof.json(), list)


def test_directed_brief_reads_only_narration_and_places_scenes() -> None:
    from voice_agent.script_cues import Pause, Speech, compile_script, plan_chunks, render_timeline

    scenes = compile_script("""
# Drone overview
## Generation instructions — silent
Speak only the text inside quotation marks.
- [beat 0.4s] means silence.
- Say IMU as “eye em you,” GPS as “gee pee ess,” and t as “tee.”

## 01 | 0:00.00–0:02.00 | Opening
[warm, personal]
“The **IMU** measures motion.”
[beat 0.4s · curious]
“GPS gives an estimate.”

## 02 | 0:02.00–0:05.50 | Ending
“Position is t squared.”
""")
    assert scenes is not None
    assert scenes[0].events == [
        Speech("The eye em you measures motion."), Pause(0.4), Speech("gee pee ess gives an estimate."),
    ]
    assert scenes[1].events == [Speech("Position is tee squared.")]
    chunks, groups = plan_chunks(scenes, chunk_script)
    sr = 1000
    audio = render_timeline(
        scenes, groups, [np.ones(500, dtype=np.float32) for _ in chunks], chunks, sr,
        lambda audios, chunks, sr: np.concatenate(audios),
    )
    assert len(audio) == 5500
    assert np.all(audio[500:900] == 0)
    assert np.all(audio[900:1400] == 1)
    assert np.all(audio[1400:2000] == 0)
    assert np.all(audio[2000:2500] == 1)


def test_narration_pause_and_stop_and_ordinary_prose() -> None:
    from voice_agent.script_cues import Pause, Speech, compile_script

    assert compile_script("We stopped here to explain the drone.") is None
    scenes = compile_script("Start here.\nTake a break of 2 sec.\nContinue here. [stop here] Do not read this.")
    assert scenes is not None
    assert scenes[0].events == [Speech("Start here."), Pause(2), Speech("Continue here.")]


def test_narration_continues_after_timed_pause_or_explicit_resume() -> None:
    from voice_agent.script_cues import Pause, Speech, compile_script

    scenes = compile_script("""
Start the story.
Pause for two seconds before continuing.
The drone takes off.
[hold until resume]
This is a production note. It should not be spoken.
[continue here]
The drone lands.
End the narration.
Leave this out.
""")
    assert scenes is not None
    assert scenes[0].events == [
        Speech("Start the story."), Pause(2), Speech("The drone takes off."), Speech("The drone lands."),
    ]
    with pytest.raises(ValueError, match="no resume cue"):
        compile_script("Start the story.\n[hold until resume]\nThis is a production note.")


def test_script_plan_rejects_rewritten_narration(monkeypatch) -> None:
    import json

    from voice_agent import script_planner

    monkeypatch.setattr(script_planner, "_ensure_ollama", lambda: None)
    content = json.dumps({"events": [{"kind": "speak", "text": "The plane turns.", "seconds": 0}]})
    monkeypatch.setattr(
        script_planner,
        "_ollama_json",
        lambda *args, **kwargs: {"message": {"content": content}},
    )

    with TestClient(app) as client:
        response = client.post("/api/script-plan", data={"script": "The drone turns."})
    assert response.status_code == 400
    assert "tried to change the narration" in response.json()["detail"]
