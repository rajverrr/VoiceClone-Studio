import { Check, Sparkles, X } from "lucide-react";
import { useState } from "react";
import { CREDIT_PACKS, type CreditPack } from "../lib/packs";
import { supabase } from "../lib/supabase";

interface PricingModalProps {
  open: boolean;
  onClose: () => void;
  userEmail: string;
  onCreditsUpdated: (newCreditsSeconds: number) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

async function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (window.Razorpay) return true;
  return new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function PricingModal({ open, onClose, userEmail, onCreditsUpdated }: PricingModalProps) {
  const [busyPack, setBusyPack] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleBuy(pack: CreditPack) {
    const client = supabase;
    if (!client) return;
    setError(null);
    setBusyPack(pack.id);

    try {
      const loaded = await loadRazorpayCheckoutScript();
      if (!loaded || !window.Razorpay) {
        throw new Error("Could not load Razorpay checkout. Check your internet connection.");
      }

      const { data, error: fnErr } = await client.functions.invoke("create-razorpay-order", {
        body: { pack_id: pack.id },
      });
      if (fnErr || !data?.order_id) {
        throw new Error(fnErr?.message || data?.error || "Failed creating payment order.");
      }

      const rzp = new window.Razorpay({
        key: data.key_id,
        amount: data.amount,
        currency: data.currency,
        name: "VoiceClone Studio",
        description: `${pack.name} — ${pack.minutesLabel}`,
        order_id: data.order_id,
        prefill: { email: userEmail },
        theme: { color: "#6366f1" },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          const { data: verifyData, error: verifyErr } = await client.functions.invoke(
            "verify-razorpay-payment",
            { body: response },
          );
          if (verifyErr || !verifyData?.verified) {
            setError(verifyErr?.message || verifyData?.error || "Payment verification failed.");
            setBusyPack(null);
            return;
          }
          onCreditsUpdated(verifyData.credits_seconds);
          setBusyPack(null);
          onClose();
        },
        modal: {
          ondismiss: () => setBusyPack(null),
        },
      });
      rzp.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusyPack(null);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-4xl rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-bold text-white">
              <Sparkles className="h-5 w-5 text-cyan-400" />
              Buy Voiceover Minutes (Pay-As-You-Go)
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              One-time packs via UPI, Cards, or Netbanking. Credits never expire. Unused reserved time is refunded automatically.
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Close pricing"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        )}

        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {CREDIT_PACKS.map((pack) => (
            <div
              key={pack.id}
              className={`flex flex-col justify-between rounded-xl border p-5 ${
                pack.badge
                  ? "border-indigo-500/70 bg-indigo-950/30"
                  : "border-slate-800 bg-slate-950/60"
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-white">{pack.name}</h3>
                  {pack.badge && (
                    <span className="rounded-full bg-indigo-500/20 px-2.5 py-0.5 text-xs font-medium text-indigo-300">
                      {pack.badge}
                    </span>
                  )}
                </div>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="text-3xl font-bold text-white">₹{pack.amountInr}</span>
                  <span className="text-sm text-slate-400">/ {pack.minutesLabel}</span>
                </div>
                <ul className="mt-4 space-y-2 text-sm text-slate-300">
                  {pack.perks.map((perk) => (
                    <li key={perk} className="flex items-center gap-2">
                      <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                      {perk}
                    </li>
                  ))}
                </ul>
              </div>
              <button
                disabled={busyPack !== null}
                onClick={() => handleBuy(pack)}
                className="mt-6 w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
              >
                {busyPack === pack.id ? "Opening Razorpay..." : `Pay ₹${pack.amountInr}`}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
