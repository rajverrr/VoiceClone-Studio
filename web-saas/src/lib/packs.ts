export type VoiceEngineId = "auto" | "chatterbox" | "qwen3_tts";

export interface VoiceEngineOption {
  id: VoiceEngineId;
  label: string;
  shortLabel: string;
  badge: string;
  description: string;
}

export const VOICE_ENGINES: VoiceEngineOption[] = [
  {
    id: "auto",
    label: "Smart Mix (Auto)",
    shortLabel: "Smart Auto",
    badge: "Recommended",
    description:
      "Uses Chatterbox for expressive English voice cloning and Qwen3-TTS for Hindi, Hinglish & exact accent/style locking.",
  },
  {
    id: "chatterbox",
    label: "Chatterbox · Expressive Voice",
    shortLabel: "Chatterbox",
    badge: "English · Human Tone",
    description:
      "Resemble AI Chatterbox (MIT). Warm conversational voice cloning with natural breath, pacing, and emotion control.",
  },
  {
    id: "qwen3_tts",
    label: "Qwen3-TTS · Style & Accent",
    shortLabel: "Qwen3-TTS",
    badge: "Accent + Multilingual",
    description:
      "Qwen3-TTS 1.7B + Whisper ICL. Preserves regional accent, speaking cadence, Hindi, Hinglish & multilingual delivery.",
  },
];

export function resolveEffectiveEngine(
  engine: VoiceEngineId,
  language: string,
): "chatterbox" | "qwen3_tts" {
  if (engine === "chatterbox" || engine === "qwen3_tts") return engine;
  return language.trim().toLowerCase() === "english" ? "chatterbox" : "qwen3_tts";
}

export function formatEngineLabel(engine?: string | null): string {
  if (engine === "chatterbox") return "Chatterbox";
  if (engine === "qwen3_tts") return "Qwen3-TTS 1.7B";
  return "Qwen3-TTS 1.7B";
}

export interface CreditPack {
  id: "starter" | "creator" | "pro";
  name: string;
  amountInr: number;
  creditsSeconds: number;
  minutesLabel: string;
  badge?: string;
  perks: string[];
}

export const CREDIT_PACKS: CreditPack[] = [
  {
    id: "starter",
    name: "Starter Pack",
    amountInr: 249,
    creditsSeconds: 1500,
    minutesLabel: "25 minutes",
    perks: ["Any audio or video reference", "WAV + MP3 export", "Credits never expire"],
  },
  {
    id: "creator",
    name: "Creator Pack",
    amountInr: 699,
    creditsSeconds: 5400,
    minutesLabel: "90 minutes",
    badge: "Most Popular",
    perks: ["Best value for YouTube & Reels", "Reusable saved voice profiles", "Credits never expire"],
  },
  {
    id: "pro",
    name: "Studio Pro Pack",
    amountInr: 1499,
    creditsSeconds: 15000,
    minutesLabel: "250 minutes",
    perks: ["₹6/min effective rate", "Multi-scene long scripts", "Priority GPU queue"],
  },
];

export interface ScriptPreset {
  id: string;
  label: string;
  language: "English" | "Hindi" | "Auto";
  text: string;
}

export const SCRIPT_PRESETS: ScriptPreset[] = [
  {
    id: "yt-hook",
    label: "YouTube Hook",
    language: "English",
    text: "Most creators spend three hours re-recording a sixty-second intro because one word felt off.\n\nInstead, keep your natural tone, fix the script in text, and render studio-grade narration in seconds.",
  },
  {
    id: "reel-story",
    label: "Reel / Shorts",
    language: "English",
    text: "Here is the exact workflow I use to turn a raw phone clip into clean voiceovers.\n\nRecord once in a quiet room, type your lines with natural pauses, and export crisp MP3 or WAV.",
  },
  {
    id: "hinglish",
    label: "Hinglish / Auto",
    language: "Auto",
    text: "Aaj ke video mein hum dekhenge ki aap apni real voice aur natural accent ko bina studio mic ke kaise clone kar sakte ho.\n\nBas ek clean ten-second clip upload karo, script paste karo, aur audio ready.",
  },
  {
    id: "podcast-intro",
    label: "Podcast Intro",
    language: "English",
    text: "Welcome back to the show. Today we are breaking down how builders ship faster without sacrificing craft, audio clarity, or authenticity.",
  },
];

export function countWords(script: string): number {
  return script.trim() ? script.trim().split(/\s+/).filter(Boolean).length : 0;
}

export function estimateScriptChunks(script: string): number {
  const cleaned = script.trim();
  if (!cleaned) return 0;
  return Math.max(1, Math.ceil(cleaned.length / 190));
}

export function estimateScriptSeconds(script: string): number {
  const scenes = script.matchAll(/^#{1,6}\s+[^|\n]*\|\s*\d{1,3}:\d{2}(?:\.\d{1,3})?\s*[-–—]\s*(\d{1,3}):(\d{2}(?:\.\d{1,3})?)\s*(?:\||$)/gm);
  let timelineEnd = 0;
  for (const [, minutes, seconds] of scenes) {
    timelineEnd = Math.max(timelineEnd, Number(minutes) * 60 + Number(seconds));
  }
  if (timelineEnd > 0 && timelineEnd <= 1800) return Math.max(15, Math.ceil(timelineEnd));

  const words = countWords(script);
  if (!words) return 0;
  return Math.max(15, Math.ceil(words / 2.2) + 8);
}

export function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

export function formatClockTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const whole = Math.floor(sec);
  const m = Math.floor(whole / 60);
  const s = whole % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
