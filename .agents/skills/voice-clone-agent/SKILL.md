---
name: voice-clone-agent
description: >-
  Local free Apple Silicon (MLX) voice and accent cloning agent. Use whenever the
  user provides a reference audio or video file and wants a script spoken in their
  exact voice and accent, or wants to save/reuse a voice profile or launch the Voice Clone Studio.
---

# Voice & Accent Clone Agent

You have a local, 100% free Apple Silicon MLX voice cloning pipeline installed in `/Users/rajveersingh/voice`.

## Capabilities
- Accepts **any audio or video** reference (`.mp4`, `.mov`, `.mkv`, `.webm`, `.wav`, `.mp3`, `.m4a`, `.flac`, `.ogg`).
- Automatically extracts 24kHz mono speech, selects the cleanest ~10-second speech window, and auto-transcribes it verbatim via `mlx-whisper` so regional accent & cadence are preserved accurately.
- Supports long multi-paragraph scripts by chunking along natural sentence/clause boundaries and crossfading seamlessly.
- Exports both `.wav` (24kHz PCM) and `.mp3` (192kbps).

## Engines (all free & local)
- `qwen3_tts` (default): `mlx-community/Qwen3-TTS-12Hz-1.7B-Base-8bit` — recommended for **natural human rhythm, intonation, and accent preservation** (runs faster than real-time on M4).
- `chatterbox`: `mlx-community/Chatterbox-TTS-8bit` — expressive conversational delivery.
- `f5_tts`: `lucasnewman/f5-tts-mlx` — raw flow-matching acoustic cadence cloning.
- `qwen3_tts_fast`: `mlx-community/Qwen3-TTS-12Hz-0.6B-Base-8bit` — lighter memory variant.

## How to Run from Antigravity
1. **Clone a script from a voice or video file:**
   ```bash
   /Users/rajveersingh/voice/.venv/bin/python -m voice_agent.cli clone \
     --ref "/path/to/voice_or_video.mp4" \
     --script "Your full script here." \
     --engine qwen3_tts \
     --save-profile "Rajveer"
   ```
   Or pass `--script-file /path/to/script.txt` for long scripts.
2. **Reuse a saved voice profile:**
   ```bash
   /Users/rajveersingh/voice/.venv/bin/python -m voice_agent.cli clone \
     --profile "rajveer-v2" \
     --script-file "/path/to/script.txt"
   ```
3. **Launch the Web Studio UI:**
   ```bash
   /Users/rajveersingh/voice/run_studio.sh
   ```
   Runs at `http://127.0.0.1:7865`.

## Quality Tips for Exact Accent
- Use `--engine f5_tts` with `--steps 16` (or `24` for maximum polish) when accent fidelity is top priority.
- If the reference audio has multiple speakers or long music intro, pass `--start <sec> --end <sec>` pointing to 6–12 seconds of clean solo speech.
- If auto-transcription mishears a proper noun or regional word in the reference clip, pass `--ref-text "<exact verbatim transcript>"` or edit it in the Web UI.
