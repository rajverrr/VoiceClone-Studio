"""Local language-model planning for scripts with free-form directions."""

from __future__ import annotations

import atexit
import json
import os
import re
import shutil
import subprocess
import threading
import time
from urllib.error import URLError
from urllib.request import Request, urlopen

from .script_cues import Pause, Speech, compile_script

_OLLAMA = "http://127.0.0.1:11434"
_MODEL = "llama3.2:3b"
_START_LOCK = threading.Lock()
_SCHEMA = {
    "type": "object",
    "required": ["events"],
    "properties": {
        "events": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "kind": {"type": "string", "enum": ["speak", "pause", "slow", "stop"]},
                    "text": {"type": "string"},
                    "seconds": {"type": "number", "minimum": 0, "maximum": 60},
                },
                "required": ["kind", "text", "seconds"],
                "additionalProperties": False,
            },
        },
    },
    "additionalProperties": False,
}
_PROMPT = """You are a voiceover director converting a user's draft into a playback plan.
Separate actual narration from instructions to the voice actor, scene labels, notes, and other metadata.
For each spoken segment, copy the original words verbatim, in order. Never rewrite, add, or paraphrase speech.
Treat lines in an ordinary narrative as speech, including dialogue or instructions addressed to the audience.
Omit notes addressed to the narrator. Interpret them even without brackets, including numbers written as words.
Emit a pause with seconds for silence directions. Use 0.5 seconds for an untimed beat.
Emit slow immediately before the affected spoken passage if the direction explicitly calls for slower delivery.
Distinguish a timed break, a temporary hold, and a final stop. After a timed break, resume speech automatically.
For a temporary hold until a later resume marker, skip the intervening text and continue at that marker.
If a direction ends the take completely, emit stop and omit everything after it.
Don't confuse the word stop in spoken content with a direction.
Use empty text and zero seconds for stop/slow, empty text for pause, and zero seconds for speak.
Return only a JSON object with an events array, matching this example:
{"events":[{"kind":"speak","text":"How far did it travel?","seconds":0},{"kind":"pause","text":"","seconds":2},{"kind":"speak","text":"It traveled four metres.","seconds":0},{"kind":"stop","text":"","seconds":0}]}"""


def _ollama_json(path: str, body: dict | None = None, timeout: int = 3) -> dict:
    data = json.dumps(body).encode() if body is not None else None
    request = Request(_OLLAMA + path, data=data, headers={"Content-Type": "application/json"})
    with urlopen(request, timeout=timeout) as response:
        return json.load(response)


def _ensure_ollama() -> None:
    with _START_LOCK:
        try:
            _ollama_json("/api/tags")
            return
        except URLError:
            pass

        executable = shutil.which("ollama")
        if not executable:
            raise RuntimeError(f"Smart script planning needs Ollama and the {_MODEL} model.")

        process = subprocess.Popen(
            [executable, "serve"],
            env={**os.environ, "OLLAMA_HOST": "127.0.0.1:11434"},
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        atexit.register(process.terminate)
        for _ in range(40):
            time.sleep(0.25)
            try:
                _ollama_json("/api/tags")
                return
            except URLError:
                if process.poll() is not None:
                    break
        process.terminate()
        raise RuntimeError("Could not start Ollama for smart script planning.")


def _normal_text(text: str) -> str:
    return " ".join(re.sub(r"\*\*|__", "", text).split())


def interpret_script(script: str) -> str:
    """Use the local model to classify narration without letting it rewrite the words."""
    if not script.strip() or len(script) > 15000:
        raise ValueError("Enter a script between 1 and 15,000 characters.")

    # Explicit scene timings and quote-only briefs already specify a complete plan.
    if re.search(r"\bspeak only (?:the )?text (?:inside|in) quotation marks\b", script, re.I):
        compile_script(script)
        return script

    _ensure_ollama()
    model = os.environ.get("VOICE_SCRIPT_MODEL", _MODEL)
    try:
        result = _ollama_json("/api/chat", {
            "model": model,
            "messages": [{"role": "system", "content": _PROMPT}, {"role": "user", "content": script}],
            "format": _SCHEMA,
            "options": {"temperature": 0, "num_ctx": min(16384, max(4096, len(script)))},
            "stream": False,
            "think": False,
            "keep_alive": 0,
        }, timeout=180)
        events = json.loads(result["message"]["content"])["events"]
    except (URLError, TimeoutError) as exc:
        raise RuntimeError(f"Smart script planning could not run {model} locally. Check that the model is installed in Ollama.") from exc
    except (KeyError, ValueError) as exc:
        raise RuntimeError("The script planner returned an unreadable plan. Try reviewing a shorter section.") from exc

    source = _normal_text(script)
    quote_translation = str.maketrans({'“': '’', '”': '’', '"': '’'})
    chunks = ["Speak only the text inside quotation marks.", "## Narration"]
    cursor = 0
    for event in events:
        kind = event.get("kind")
        if kind == "stop":
            chunks.append("[stop here]")
            break
        if kind == "pause":
            seconds = float(event["seconds"])
            if not 0 <= seconds <= 60:
                raise ValueError("The planner returned an invalid pause length.")
            chunks.append(f"[pause {seconds:.3f}s]")
        elif kind == "slow":
            chunks.append("[slow ending]")
        elif kind == "speak":
            text = _normal_text(event["text"])
            offset = source.find(text, cursor)
            if not text or offset < 0:
                raise ValueError("The planner tried to change the narration. Nothing was generated.")
            cursor = offset + len(text)
            chunks.append(f"“{text.translate(quote_translation)}”")
        else:
            raise ValueError("The planner returned an unsupported direction.")
    prepared = "\n".join(chunks)
    compile_script(prepared)
    return prepared


def preview_script(script: str) -> list[str]:
    scenes = compile_script(script)
    if scenes is None:
        return [script.strip()]
    preview = []
    for scene in scenes:
        if scene.start is not None:
            end = f"–{scene.end:g}" if scene.end is not None else ""
            preview.append(f"[Scene {scene.start:g}{end}s]")
        for event in scene.events:
            if isinstance(event, Pause):
                preview.append(f"[Pause {event.seconds:g}s]")
            elif isinstance(event, Speech):
                preview.append(f"[Slower] {event.text}" if event.slow else event.text)
    return preview
