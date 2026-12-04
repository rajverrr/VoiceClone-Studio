"use client";

import { ArrowRight, Download, Mic, Play, Upload, Volume2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { buildDemoPreviewWavUrl } from "../lib/audio/demoSpeech";
import { countWords, estimateScriptSeconds, formatSeconds, SCRIPT_PRESETS } from "../lib/packs";
import { WaveSurferPlayer } from "./WaveSurferPlayer";

type DemoTab = "tts" | "clone";

const DEMO_VOICES = [
  { id: "narrator", name: "Rohan — Studio Narrator", pitchHz: 118, tag: "Warm Baritone · English" },
  { id: "editorial", name: "Meera — Documentary", pitchHz: 168, tag: "Crisp · English & Hindi" },
  { id: "podcast", name: "Arjun — Conversational", pitchHz: 142, tag: "Natural · Hinglish" },
] as const;

export function InteractivePlayground() {
  const [tab, setTab] = useState<DemoTab>("tts");
  const [text, setText] = useState<string>(SCRIPT_PRESETS[0].text);
  const [voiceId, setVoiceId] = useState<string>(DEMO_VOICES[0].id);
  const [language, setLanguage] = useState<string>("English");
  const [sampleName, setSampleName] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string>("");
  const [statusLabel, setStatusLabel] = useState<string>(
    "Acoustic demo ready — sign in to /studio for live GPU synthesis",
  );

  useEffect(() => {
    const initial = buildDemoPreviewWavUrl(SCRIPT_PRESETS[0].text, DEMO_VOICES[0].pitchHz);
    setAudioUrl(initial);
    return () => {
      URL.revokeObjectURL(initial);
    };
  }, []);

  function handleGenerateDemo() {
    if (!text.trim()) return;
    const selected = DEMO_VOICES.find((v) => v.id === voiceId) || DEMO_VOICES[0];
    const nextUrl = buildDemoPreviewWavUrl(text, selected.pitchHz);
    setAudioUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nextUrl;
    });
    setStatusLabel(
      `Demo preview · ${selected.name.split("—")[0].trim()} · ${language}`,
    );
  }

  const words = countWords(text);
  const estSec = estimateScriptSeconds(text);

  return (
    <section id="demo" aria-labelledby="demo-heading" className="py-16 sm:py-24">
      <div className="mx-auto max-w-[1320px] px-5 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2
              id="demo-heading"
              className="text-3xl font-semibold tracking-[-0.03em] text-[#111111] sm:text-4xl"
            >
              Experience the studio{" "}
              <span className="font-serif-editorial italic font-normal text-[#FF4800]">
                in seconds.
              </span>
            </h2>
            <p className="mt-2 max-w-xl text-sm text-[#666666]">
              Explore Text to Speech and Voice Cloning directly below. Public previews run locally via Web Audio; authenticated users run full 24&nbsp;kHz neural cloning in Voice Lab.
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-[#E5E1DB] bg-[#FFFFFF] p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => setTab("tts")}
              className={`rounded-lg px-4 py-2 transition-colors ${
                tab === "tts"
                  ? "bg-[#111111] text-white"
                  : "text-[#666666] hover:text-[#111111]"
              }`}
            >
              Text to Speech
            </button>
            <button
              type="button"
              onClick={() => setTab("clone")}
              className={`rounded-lg px-4 py-2 transition-colors ${
                tab === "clone"
                  ? "bg-[#111111] text-white"
                  : "text-[#666666] hover:text-[#111111]"
              }`}
            >
              Voice Cloning
            </button>
          </div>
        </div>

        {/* Clean White Elevated Product Frame */}
        <div className="mt-7 overflow-hidden rounded-2xl border border-[#E5E1DB] bg-[#FFFFFF] shadow-[0_8px_30px_rgba(17,17,17,0.04)]">
          {tab === "tts" ? (
            <div className="grid lg:grid-cols-12">
              {/* Left Editor */}
              <div className="flex min-w-0 flex-col justify-between p-5 sm:p-8 lg:col-span-7">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {SCRIPT_PRESETS.slice(0, 3).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setText(p.text);
                            setLanguage(p.language);
                          }}
                          className="rounded-lg border border-[#E5E1DB] bg-[#FAF8F5] px-2.5 py-1 text-xs font-medium text-[#666666] transition-colors hover:border-[#FF4800] hover:text-[#111111]"
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                    <span className="font-mono text-[11px] text-[#666666] tabular-nums">
                      {words} words · ~{formatSeconds(estSec)}
                    </span>
                  </div>

                  <textarea
                    rows={6}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    aria-label="Demo script"
                    placeholder="Type or paste a script to preview…"
                    className="mt-4 w-full resize-none rounded-xl border border-[#E5E1DB] bg-[#FAF8F5] p-4 text-[15px] leading-relaxed text-[#111111] placeholder:text-[#666666] focus-visible:border-[#111111] focus-visible:outline-none"
                  />
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <select
                      aria-label="Select demo voice"
                      value={voiceId}
                      onChange={(e) => setVoiceId(e.target.value)}
                      className="rounded-xl border border-[#E5E1DB] bg-[#FAF8F5] px-3 py-2 text-xs font-medium text-[#111111]"
                    >
                      {DEMO_VOICES.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="Select language"
                      value={language}
                      onChange={(e) => setLanguage(e.target.value)}
                      className="rounded-xl border border-[#E5E1DB] bg-[#FAF8F5] px-3 py-2 text-xs font-medium text-[#111111]"
                    >
                      <option value="English">English</option>
                      <option value="Hindi">Hindi</option>
                      <option value="Auto">Auto / Hinglish</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={handleGenerateDemo}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#FF4800] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#E63F00]"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    Generate Demo
                  </button>
                </div>
              </div>

              {/* Right Dark Audio Output Panel */}
              <div className="flex min-w-0 flex-col justify-between bg-[#141414] p-5 text-white sm:p-8 lg:col-span-5">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-xs font-medium text-[#FAF8F5]">
                      <Volume2 className="h-4 w-4 text-[#FF4800]" aria-hidden="true" />
                      Demo Audio Output
                    </span>
                    <span className="rounded-md bg-white/10 px-2 py-0.5 font-mono text-[10px] text-[#FAF8F5]">
                      DEMO MODE
                    </span>
                  </div>

                  <p className="mt-2 text-xs text-[#9C9790]">{statusLabel}</p>

                  <div className="mt-6">
                    {audioUrl && (
                      <WaveSurferPlayer
                        src={audioUrl}
                        title="Interactive demo waveform"
                        theme="dark"
                        height={68}
                      />
                    )}
                  </div>
                </div>

                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#2C2C2C] pt-5">
                  {audioUrl && (
                    <a
                      href={audioUrl}
                      download="voiceclone_studio_demo.wav"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#FAF8F5] hover:text-[#FF4800]"
                    >
                      <Download className="h-3.5 w-3.5" /> Download Demo WAV
                    </a>
                  )}
                  <Link
                    href="/studio/tts"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF4800] hover:underline"
                  >
                    Open Full Studio <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid lg:grid-cols-12">
              <div className="space-y-5 p-6 sm:p-8 lg:col-span-7">
                <div>
                  <h3 className="text-lg font-semibold text-[#111111]">
                    Voice Cloning Preview
                  </h3>
                  <p className="mt-1 text-sm text-[#666666]">
                    Test attaching a sample file or jump straight into Voice Lab to record with your microphone and clone your exact voice.
                  </p>
                </div>

                <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-[#E5E1DB] bg-[#FAF8F5] p-8 text-center transition-colors hover:border-[#FF4800]">
                  <input
                    type="file"
                    accept="audio/*,video/*"
                    className="hidden"
                    onChange={(e) => setSampleName(e.target.files?.[0]?.name || null)}
                  />
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#FFFFFF] text-[#FF4800] shadow-xs">
                    <Upload className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="mt-3 text-sm font-medium text-[#111111]">
                    {sampleName ? `Selected: ${sampleName}` : "Choose a sample clip (MP4, WAV, MP3, M4A)"}
                  </div>
                  <div className="mt-1 text-xs text-[#666666]">
                    8–15 seconds of clear speech produces the most faithful vocal match.
                  </div>
                </label>

                <div className="flex flex-wrap items-center gap-3">
                  <Link
                    href="/studio/voice-lab"
                    className="inline-flex items-center gap-2 rounded-xl bg-[#FF4800] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#E63F00]"
                  >
                    <Mic className="h-3.5 w-3.5" />
                    Continue in Voice Lab
                  </Link>
                  <span className="text-xs text-[#666666]">
                    Requires speaker consent &amp; free account (60s free included)
                  </span>
                </div>
              </div>

              <div className="flex flex-col justify-between bg-[#141414] p-6 text-white sm:p-8 lg:col-span-5">
                <div>
                  <div className="text-xs font-medium text-[#FF4800]">Cloning Pipeline</div>
                  <ul className="mt-4 space-y-3 text-xs leading-relaxed text-[#D0CBC3]">
                    <li>1. Extracts 24 kHz mono audio &amp; isolates the cleanest 10s window</li>
                    <li>2. Transcribes your reference speech verbatim via Whisper</li>
                    <li>3. Synthesizes scripts while preserving tone and regional accent</li>
                  </ul>
                </div>

                <Link
                  href="/signup"
                  className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-[#111111] transition-colors hover:bg-[#FF4800] hover:text-white"
                >
                  Claim 60s Free Trial <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
