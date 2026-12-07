"""Compile narration directions into speech and a timed audio plan."""

from __future__ import annotations

import re
import subprocess
from dataclasses import dataclass, field
from typing import Callable, Sequence

_QUOTED_ONLY = re.compile(r"\bspeak only (?:the )?text (?:inside|in) quotation marks\b", re.I)
_QUOTED_OR_BRACKET = re.compile(r'“([^”]+)”|"([^"]+)"|\[([^\[\]\n]+)\]')
_TIME = r"\d{1,3}:\d{2}(?:\.\d{1,3})?"
_SCENE = re.compile(rf"^\s*#{{1,6}}\s+[^|]*\|\s*({_TIME})\s*[-–—]\s*({_TIME})\s*(?:\||$)")
_STOP = re.compile(
    r"^(?:stop(?: here| speaking| narration| generation)?|end (?:the )?(?:narration|voiceover|take)|"
    r"cut(?: the recording)? here|(?:do not|don't) read (?:anything|the rest) (?:after|past) this(?: point)?)[.!]?$",
    re.I,
)
_HOLD = re.compile(
    r"^(?:hold|pause|stop)(?: narration| speaking)?\s+(?:until|and wait for)\s+"
    r"(?:the\s+)?(?:resume|continue)(?:\s+(?:cue|marker))?[.!]?$", re.I,
)
_RESUME = re.compile(r"^(?:resume|continue)(?: (?:here|speaking|narration|the narration))?[:.!]?$", re.I)
_SECONDS = {word: index for index, word in enumerate(
    ("zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten")
)}
_DURATION = re.compile(
    r"^(?:beat|pause(?: for| of)?|wait(?: for)?|stop for|take a break(?: of| for)?|leave|"
    r"give (?:the )?(?:listener|audience|viewer)s?)"
    r"(?:\s*[:=])?\s+(\d+(?:\.\d+)?|"
    + "|".join(_SECONDS) +
    r")\s*(?:s|secs?|seconds?)\b(?:\s+(?:of silence|before (?:continuing|resuming)|"
    r"to (?:think|breathe|let that sink in)))?[.!]?(?:\s*(?:[·,;]|then continue\b).*)?$",
    re.I,
)
_BRACKET = re.compile(r"\[([^\[\]\n]+)\]")
_PRONUNCIATION = re.compile(r'\b([A-Za-z][A-Za-z0-9]*)\s+as\s+(?:“([^”]+)”|"([^"]+)")')


@dataclass
class Speech:
    text: str
    slow: bool = False


@dataclass
class Pause:
    seconds: float


@dataclass
class Scene:
    start: float | None = None
    end: float | None = None
    events: list[Speech | Pause] = field(default_factory=list)


def _timestamp(value: str) -> float:
    minutes, seconds = value.split(":")
    if float(seconds) >= 60:
        raise ValueError(f"Invalid scene timestamp {value}.")
    return int(minutes) * 60 + float(seconds)


def _direction(value: str) -> float | str | None:
    value = value.strip()
    if _HOLD.fullmatch(value):
        return "hold"
    if _RESUME.fullmatch(value):
        return "resume"
    if _STOP.fullmatch(value):
        return "stop"
    match = _DURATION.fullmatch(value)
    if match:
        number = match[1].lower()
        seconds = float(_SECONDS[number]) if number in _SECONDS else float(number)
        if seconds > 60:
            raise ValueError("A single pause can be at most 60 seconds.")
        return seconds
    if re.search(r"\b(?:slow ending|slow down|slower)\b", value, re.I):
        return "slow"
    return None


def compile_script(script: str) -> list[Scene] | None:
    """Return a cue plan, or None to keep ordinary prose on its existing path."""
    quoted_only = bool(_QUOTED_ONLY.search(script))
    scene = Scene()
    scenes = [scene]
    recognized = quoted_only
    in_instructions = False
    slow_next = False
    holding = False
    pronunciations: dict[str, str] = {}

    def speak(text: str) -> None:
        nonlocal slow_next
        if holding:
            return
        text = re.sub(r"\*\*(.+?)\*\*|__(.+?)__", lambda m: m[1] or m[2], text).strip()
        if not text:
            return
        for word, pronunciation in pronunciations.items():
            text = re.sub(rf"\b{re.escape(word)}\b", lambda _: pronunciation, text)
        scene.events.append(Speech(text, slow_next))
        slow_next = False

    def cue(direction: float | str) -> bool:
        nonlocal recognized, slow_next, holding
        recognized = True
        if direction == "resume":
            holding = False
            return True
        if direction == "hold":
            holding = True
            slow_next = False
            return True
        if holding:
            return True
        if direction == "stop":
            return False
        if direction == "slow":
            slow_next = True
        else:
            scene.events.append(Pause(float(direction)))
        return True

    for line in script.splitlines():
        line = line.strip()
        if quoted_only and re.match(r"^#{1,6}\s+generation instructions\b", line, re.I):
            in_instructions = True
            continue

        match = _SCENE.match(line)
        if match:
            start, end = map(_timestamp, match.groups())
            if not 0 <= start < end <= 1800 or (scene.end is not None and start < scene.end):
                raise ValueError("Scene times must be in order and fit within 30 minutes.")
            if scene.start is None and scene.events:
                raise ValueError("Put a scene time above the first spoken line in a timed script.")
            in_instructions = False
            recognized = True
            scene = Scene(start, end)
            scenes.append(scene)
            continue

        if in_instructions:
            if re.match(r"^(?:[-*]\s+)?say\s+", line, re.I):
                pronunciations.update(
                    (m[1], (m[2] or m[3]).rstrip(".,;")) for m in _PRONUNCIATION.finditer(line)
                )
            if not line.startswith(("“", '"')) and not re.match(r"^#{1,6}\s+narration\b", line, re.I):
                continue
            in_instructions = False

        if not line or (quoted_only and line.startswith("#")):
            continue
        standalone = _direction(line)
        if standalone is not None:
            if not cue(standalone):
                scene.end = None
                break
            continue

        pattern = _QUOTED_OR_BRACKET if quoted_only else _BRACKET
        start = 0
        stopped = False
        for match in pattern.finditer(line):
            if quoted_only and (match[1] is not None or match[2] is not None):
                speak(match[1] or match[2])
                continue
            value = match[3] if quoted_only else match[1]
            direction = _direction(value)
            if direction is None:
                continue
            if not quoted_only:
                speak(line[start:match.start()])
                start = match.end()
            if not cue(direction):
                scene.end = None
                stopped = True
                break
            if re.search(r"\bslow ending\b", value, re.I):
                slow_next = True
        if stopped:
            break
        if not quoted_only:
            speak(line[start:])
    if not recognized:
        return None
    if holding:
        raise ValueError("The script asks to hold narration but has no resume cue.")
    if not any(isinstance(event, Speech) for part in scenes for event in part.events):
        raise ValueError("The script has no narration to speak.")
    if sum(event.seconds for part in scenes for event in part.events if isinstance(event, Pause)) > 1800:
        raise ValueError("Script pauses can total at most 30 minutes.")
    return [part for part in scenes if part.events or part.start is not None]


def plan_chunks(scenes, chunker):
    """Flatten spoken events into model chunks and retain their positions in the plan."""
    chunks = []
    events = []
    for scene in scenes:
        group = []
        for event in scene.events:
            if isinstance(event, Pause):
                group.append(event)
            else:
                start = len(chunks)
                chunks.extend(chunker(event.text))
                group.append((event, slice(start, len(chunks))))
        events.append(group)
    return chunks, events


def render_timeline(
    scenes: Sequence[Scene],
    groups,
    audios,
    chunks,
    sr: int,
    stitch: Callable,
    ffmpeg: str = "ffmpeg",
):
    """Place narration on the timeline, preserving the length of explicit pauses."""
    import numpy as np

    def change_tempo(audio, factor):
        process = subprocess.run(
            [ffmpeg, "-v", "error", "-f", "f32le", "-ar", str(sr), "-ac", "1", "-i", "pipe:0",
             "-af", f"atempo={factor:.6f}", "-f", "f32le", "pipe:1"],
            input=np.asarray(audio, dtype="<f4").tobytes(), capture_output=True, check=True,
        )
        result = np.frombuffer(process.stdout, dtype="<f4")
        if not len(result):
            raise ValueError("A timed line was too short to adjust its delivery.")
        return result

    timeline = []
    cursor = 0
    for scene, group in zip(scenes, groups):
        if scene.start is not None:
            start = round(scene.start * sr)
            timeline.append(np.zeros(start - cursor, dtype=np.float32))
            cursor = start

        rendered = []
        for index, item in enumerate(group):
            if isinstance(item, Pause):
                rendered.append((True, np.zeros(round(item.seconds * sr), dtype=np.float32)))
                continue
            event, span = item
            audio = stitch(audios[span], chunks[span], sr)
            if event.slow:
                audio = change_tempo(audio, 0.92)
            if index + 1 < len(group) and isinstance(group[index + 1], Pause):
                # Cut the model's punctuation tail so it does not add to a specified beat.
                active = np.flatnonzero(np.abs(audio) > np.max(np.abs(audio)) * 0.005)
                if len(active):
                    audio = audio[: active[-1] + 1]
            rendered.append((False, audio))
            if index + 1 < len(group) and not isinstance(group[index + 1], Pause):
                rendered.append((True, np.zeros(round(0.18 * sr), dtype=np.float32)))

        if scene.end is not None:
            target = round(scene.end * sr)
            available = target - cursor - sum(len(wav) for silence, wav in rendered if silence)
            speech_samples = sum(len(wav) for silence, wav in rendered if not silence)
            if available < 0 or (speech_samples and speech_samples > available * 1.35):
                raise ValueError(f"Narration at {scene.start:.2f}s cannot fit its scene. Shorten the lines or extend the scene.")
            if speech_samples > available:
                factor = min(1.38, speech_samples / available + 0.025)
                rendered = [(silence, wav if silence else change_tempo(wav, factor))
                            for silence, wav in rendered]

        for _, wav in rendered:
            timeline.append(wav)
            cursor += len(wav)
        if scene.end is not None:
            if cursor > target:
                raise ValueError(f"Narration at {scene.start:.2f}s exceeded its scene window.")
            timeline.append(np.zeros(target - cursor, dtype=np.float32))
            cursor = target

    return np.concatenate(timeline)
