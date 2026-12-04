"use client";

import { X } from "lucide-react";
import { useEffect } from "react";

export type LegalDocKind = "pricing" | "privacy" | "terms" | "refunds" | "contact" | null;

interface LegalModalProps {
  doc: LegalDocKind;
  onClose: () => void;
}

const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@voiceclone-studio.in";

export function LegalModal({ doc, onClose }: LegalModalProps) {
  useEffect(() => {
    if (!doc) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [doc, onClose]);

  if (!doc) return null;

  const content: Record<Exclude<LegalDocKind, null>, { title: string; body: string[] }> = {
    pricing: {
      title: "Pricing Policy",
      body: [
        "Every new VoiceClone-Studio account receives 60 seconds of free voiceover credit to test voice and accent matching before purchasing.",
        "Starter Pack: ₹249 INR for 25 minutes (1,500 seconds) of synthesized audio.",
        "Creator Pack: ₹699 INR for 90 minutes (5,400 seconds) of synthesized audio.",
        "Studio Pro Pack: ₹1,499 INR for 250 minutes (15,000 seconds) of synthesized audio.",
        "Credits are deducted strictly based on actual generated audio duration. Unused reserved credits and failed jobs are automatically refunded to your balance.",
      ],
    },
    privacy: {
      title: "Privacy Policy",
      body: [
        "We collect only your email address for authentication, credit ledger records, and the audio/video clips you upload to perform voice synthesis.",
        "One-off uploaded reference media is automatically deleted from storage after synthesis completes. Saved voice profiles can be permanently deleted at any time from your Voice Library.",
        "We never sell user audio, voiceprints, or scripts to third parties or use your uploads to train public foundation models.",
      ],
    },
    terms: {
      title: "Terms of Service & Voice Consent Policy",
      body: [
        "You may only upload voice or video recordings of yourself, or recordings for which you hold explicit verifiable permission from the speaker.",
        "Impersonation, fraud, political deception, harassment, or cloning any third party without consent is strictly prohibited and results in immediate account termination.",
        "Generated audio uses commercially cleared open weights (Qwen3-TTS Apache 2.0 & Chatterbox TTS MIT) and may be used in monetized videos and commercial projects where you own the speaker's consent.",
      ],
    },
    refunds: {
      title: "Refund & Cancellation Policy",
      body: [
        "Failed synthesis jobs automatically restore 100% of reserved seconds to your account immediately.",
        `For duplicate charges or technical billing issues, email ${SUPPORT_EMAIL} within 7 days of purchase with your Razorpay Payment ID; approved refunds are processed to the original payment method within 5–7 business days.`,
      ],
    },
    contact: {
      title: "Contact & Abuse Takedown",
      body: [
        `Support & Billing: ${SUPPORT_EMAIL}`,
        "Voice Abuse / Unauthorized Cloning Takedown: Send the link or audio sample and proof of identity; reported unauthorized profiles are removed within 24 hours.",
      ],
    },
  };

  const active = content[doc];
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto overscroll-contain bg-[#111111]/80 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-2xl border border-[#DDD6CD] bg-[#FAF7F2] p-6 text-[#111111] shadow-2xl sm:p-8"
      >
        <div className="flex items-center justify-between border-b border-[#C5C0B8] pb-4">
          <h2 id="legal-modal-title" className="text-lg font-bold tracking-tight text-[#101010]">
            {active.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="border border-[#C5C0B8] p-1.5 text-[#101010] transition-colors hover:bg-[#E8E4DD] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4800]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-4 space-y-3 text-sm leading-relaxed text-[#646464]">
          {active.body.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </div>
      </div>
    </div>
  );
}
