import { X } from "lucide-react";

export type LegalDocKind = "pricing" | "privacy" | "terms" | "refunds" | "contact" | null;

interface LegalModalProps {
  doc: LegalDocKind;
  onClose: () => void;
}

const SUPPORT_EMAIL = import.meta.env.VITE_SUPPORT_EMAIL || "support@voiceclonestudio.in";

export function LegalModal({ doc, onClose }: LegalModalProps) {
  if (!doc) return null;

  const content: Record<Exclude<LegalDocKind, null>, { title: string; body: string[] }> = {
    pricing: {
      title: "Pricing Policy",
      body: [
        "Every new account receives 60 seconds of free voiceover credit to test voice and accent matching before purchasing.",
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
        "One-off uploaded reference videos are automatically deleted from storage after synthesis completes. Saved voice profiles can be deleted permanently at any time from your dashboard.",
        "We never sell user audio, voiceprints, or scripts to third parties or use your uploads to train public foundation models.",
      ],
    },
    terms: {
      title: "Terms of Service & Voice Consent Policy",
      body: [
        "You may only upload voice or video recordings of yourself, or recordings for which you hold explicit verifiable permission from the speaker.",
        "Impersonation, fraud, political deception, harassment, or cloning any third party without consent is strictly prohibited and results in immediate account termination.",
        "Generated audio uses commercially licensed open weights (Qwen3-TTS Apache 2.0) and may be used in monetized videos and commercial projects where you own the speaker's consent.",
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-xl rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-white">{active.title}</h2>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="mt-4 space-y-3 text-sm leading-relaxed text-slate-300">
          {active.body.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </div>
      </div>
    </div>
  );
}
