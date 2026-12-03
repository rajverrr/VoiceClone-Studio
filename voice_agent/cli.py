"""Command-line interface for the Voice & Accent Cloning Agent."""

from __future__ import annotations

import argparse
from pathlib import Path
from typing import Optional

from .engines import ENGINES
from .pipeline import clone_script, list_voice_profiles, save_voice_profile


def _cmd_clone(args: argparse.Namespace) -> None:
    script = args.script
    if args.script_file:
        script = Path(args.script_file).read_text(encoding="utf-8")
    if not script or not script.strip():
        raise SystemExit("Error: provide --script or --script-file with non-empty text.")

    def on_progress(msg: str, pct: float) -> None:
        print(f"[{int(pct * 100):3d}%] {msg}")

    res = clone_script(
        script=script,
        ref_media_path=Path(args.ref) if args.ref else None,
        profile_slug=args.profile,
        save_profile_name=args.save_profile,
        ref_text=args.ref_text,
        engine=args.engine,
        language=args.language,
        speed=args.speed,
        steps=args.steps,
        cfg_strength=args.cfg_strength,
        exaggeration=args.exaggeration,
        seed=args.seed,
        start_sec=args.start,
        end_sec=args.end,
        clean_noise=args.clean_noise,
        output_path=Path(args.out) if args.out else None,
        export_mp3=not args.no_mp3,
        progress_cb=on_progress,
    )
    print("\n=== Voice Clone Complete ===")
    print(f"Engine:          {res.engine}")
    print(f"Ref Transcript:  {res.ref_text}")
    print(f"Language:        {res.language}")
    print(f"Chunks:          {res.chunks_count}")
    print(f"Audio Duration:  {res.duration_sec}s")
    print(f"Time Elapsed:    {res.elapsed_sec}s")
    print(f"WAV Output:      {res.output_wav_path}")
    if res.output_mp3_path:
        print(f"MP3 Output:      {res.output_mp3_path}")
    if res.profile_slug:
        print(f"Saved Profile:   {res.profile_slug}")


def _cmd_prepare_ref(args: argparse.Namespace) -> None:
    prof = save_voice_profile(
        name=args.name,
        source_media_path=Path(args.ref),
        ref_text=args.ref_text,
        language=None if args.language == "auto" else args.language,
        start_sec=args.start,
        end_sec=args.end,
        clean_noise=args.clean_noise,
    )
    print(f"Saved profile '{prof.name}' (slug: {prof.slug})")
    print(f"Reference WAV: {prof.ref_wav_path} ({prof.duration_sec}s)")
    print(f"Transcript:    {prof.ref_text}")


def _cmd_profiles(_: argparse.Namespace) -> None:
    profiles = list_voice_profiles()
    if not profiles:
        print("No saved voice profiles yet.")
        return
    for p in profiles:
        print(f"- {p.slug}: {p.name} ({p.duration_sec}s, {p.language}, from {p.source_filename})")
        print(f"  transcript: {p.ref_text}")


def _cmd_serve(args: argparse.Namespace) -> None:
    import uvicorn

    print(f"Starting Voice Clone Studio at http://{args.host}:{args.port}")
    uvicorn.run("voice_agent.server:app", host=args.host, port=args.port, reload=False)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="voice-agent",
        description="Free local Apple Silicon Voice & Accent Cloning Agent",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    p_clone = sub.add_parser("clone", help="Clone a voice/video reference to speak a script.")
    p_clone.add_argument("--ref", help="Path to reference audio or video file.")
    p_clone.add_argument("--profile", help="Saved voice profile slug (alternative to --ref).")
    p_clone.add_argument("--save-profile", help="Save extracted reference as a reusable profile.")
    p_clone.add_argument("--script", help="Script text to synthesize.")
    p_clone.add_argument("--script-file", help="Path to a .txt/.md script file.")
    p_clone.add_argument("--ref-text", help="Optional exact transcript of reference clip (auto-transcribed if omitted).")
    p_clone.add_argument("--engine", default="qwen3_tts", choices=list(ENGINES), help="Cloning engine.")
    p_clone.add_argument("--language", default="auto", help="Language code or 'auto'.")
    p_clone.add_argument("--speed", type=float, default=1.0, help="Speech speed multiplier.")
    p_clone.add_argument("--steps", type=int, default=16, help="F5-TTS sampling steps (higher = cleaner).")
    p_clone.add_argument("--cfg-strength", type=float, default=2.0, help="F5-TTS guidance strength.")
    p_clone.add_argument("--exaggeration", type=float, default=0.25, help="Chatterbox expressiveness (0-1).")
    p_clone.add_argument("--seed", type=int, default=None, help="Optional random seed.")
    p_clone.add_argument("--start", type=float, default=None, help="Optional trim start (seconds).")
    p_clone.add_argument("--end", type=float, default=None, help="Optional trim end (seconds).")
    p_clone.add_argument("--clean-noise", action="store_true", help="Apply gentle noise suppression.")
    p_clone.add_argument("--out", help="Output WAV path.")
    p_clone.add_argument("--no-mp3", action="store_true", help="Skip MP3 export.")
    p_clone.set_defaults(func=_cmd_clone)

    p_prep = sub.add_parser("prepare-ref", help="Extract & save a reusable voice profile from audio/video.")
    p_prep.add_argument("--ref", required=True, help="Path to reference audio or video file.")
    p_prep.add_argument("--name", required=True, help="Profile display name.")
    p_prep.add_argument("--ref-text", help="Optional exact transcript.")
    p_prep.add_argument("--language", default="auto", help="Language hint or 'auto'.")
    p_prep.add_argument("--start", type=float, default=None, help="Trim start (seconds).")
    p_prep.add_argument("--end", type=float, default=None, help="Trim end (seconds).")
    p_prep.add_argument("--clean-noise", action="store_true", help="Apply gentle noise suppression.")
    p_prep.set_defaults(func=_cmd_prepare_ref)

    p_prof = sub.add_parser("profiles", help="List saved voice profiles.")
    p_prof.set_defaults(func=_cmd_profiles)

    p_srv = sub.add_parser("serve", help="Launch the Voice Clone Studio Web UI.")
    p_srv.add_argument("--host", default="127.0.0.1")
    p_srv.add_argument("--port", type=int, default=7865)
    p_srv.set_defaults(func=_cmd_serve)

    return parser


def main(argv: Optional[list[str]] = None) -> None:
    parser = build_parser()
    args = parser.parse_args(argv)
    args.func(args)


if __name__ == "__main__":
    main()
