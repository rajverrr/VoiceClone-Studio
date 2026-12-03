# Voice & Accent Clone Agent (100% Free & Local on Apple Silicon)

Clone your exact voice and accent from any **voice recording or video** and generate full scripts locally on your Mac using Apple MLX — no API keys, no subscriptions, no cloud uploads.

## Quick Start (Web Studio UI)

```bash
./run_studio.sh
```
Open **http://127.0.0.1:7865** in your browser:
1. Upload any **voice or video** file (`.mp4`, `.mov`, `.mkv`, `.webm`, `.wav`, `.mp3`, `.m4a`, etc.) — or pick a saved voice profile.
2. *(Optional)* Click **Extract & Auto-Transcribe Reference Clip** to preview the ~10s speech window and verify the verbatim transcript.
3. Paste your script (short or multi-paragraph) and click **Generate Script in My Voice**.
4. Play or download your `.wav` / `.mp3`.

## Quick Start (CLI)

```bash
# Clone directly from a video or voice note (and save as reusable profile)
.venv/bin/python -m voice_agent.cli clone \
  --ref /path/to/my_video.mp4 \
  --script "Hello everyone, welcome back to the channel!" \
  --save-profile "Rajveer"

# Reuse your saved profile for any long script file
.venv/bin/python -m voice_agent.cli clone \
  --profile rajveer \
  --script-file my_script.txt \
  --engine qwen3_tts
```

## Available Free Local Engines
- **`qwen3_tts`** *(default)* — `mlx-community/Qwen3-TTS-12Hz-1.7B-Base-8bit`: Best natural human cadence, intonation, and accent preservation in ICL mode (faster than real-time on Apple Silicon).
- **`chatterbox`** — `mlx-community/Chatterbox-TTS-8bit`: Expressive conversational prosody.
- **`f5_tts`** — `lucasnewman/f5-tts-mlx`: Flow-matching cloning that closely mirrors raw reference cadence.
- **`qwen3_tts_fast`** — `mlx-community/Qwen3-TTS-12Hz-0.6B-Base-8bit`: Faster, lower-memory Qwen3-TTS variant.
