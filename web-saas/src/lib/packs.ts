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

export function estimateScriptSeconds(script: string): number {
  const words = script.trim().split(/\s+/).filter(Boolean).length;
  if (!words) return 0;
  return Math.max(15, Math.ceil(words / 2.2) + 8);
}

export function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}
