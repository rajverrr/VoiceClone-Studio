"use client";

import { Check, Info, Sparkles, X } from "lucide-react";
import { useEffect, useState } from "react";
import { CREDIT_PACKS, type CreditPack } from "../lib/packs";
import { extractFunctionError, supabase } from "../lib/supabase";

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

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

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
        const msg = await extractFunctionError(fnErr, data, "Failed creating payment order.");
        throw new Error(msg);
      }

      const rzp = new window.Razorpay({
        key: data.key_id,
        amount: data.amount,
        currency: data.currency,
        name: "VoiceClone-Studio",
        description: `${pack.name} — ${pack.minutesLabel}`,
        order_id: data.order_id,
        prefill: { email: userEmail },
        theme: { color: "#FF4800" },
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
            const msg = await extractFunctionError(verifyErr, verifyData, "Payment verification failed.");
            setError(msg);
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
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pricing-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto overscroll-contain bg-[#111111]/80 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl rounded-2xl border border-[#DDD6CD] bg-[#FAF7F2] p-6 text-[#111111] shadow-2xl sm:p-8"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#C5C0B8] pb-5">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#646464]">
              PAY-AS-YOU-GO CREDIT PACKS
            </p>
            <h2 id="pricing-modal-title" className="mt-1.5 flex items-center gap-2 text-2xl font-bold tracking-tight text-[#101010]">
              <Sparkles className="h-5 w-5 text-[#FF4800]" aria-hidden="true" />
              Acquire Voice Synthesis Minutes.
            </h2>
            <p className="mt-1 text-sm text-[#646464]">
              One-time packs via UPI, Cards, or Netbanking. Credits never expire. Unused reserved time is refunded automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="border border-[#C5C0B8] p-2 text-[#101010] transition-colors hover:bg-[#E8E4DD] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4800]"
            aria-label="Close pricing"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex items-start gap-2.5 border border-[#C5C0B8] bg-[#E8E4DD] px-4 py-3 text-xs text-[#101010]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#FF4800]" aria-hidden="true" />
          <span>
            Every new account includes <strong>60 free seconds</strong>. Online top-ups unlock once Razorpay keys are added to Supabase secrets.
          </span>
        </div>

        {error && (
          <div role="alert" className="mt-4 border border-[#FF4800] bg-[#FF4800]/10 px-4 py-3 text-sm text-[#101010]">
            {error}
          </div>
        )}

        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {CREDIT_PACKS.map((pack) => (
            <div
              key={pack.id}
              className={`flex flex-col justify-between border p-5 ${
                pack.badge
                  ? "border-[#101010] bg-[#FFFFFF]"
                  : "border-[#C5C0B8] bg-[#E8E4DD]/60"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-[#101010]">
                    {pack.name}
                  </h3>
                  {pack.badge && (
                    <span className="bg-[#FF4800] px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-white">
                      {pack.badge}
                    </span>
                  )}
                </div>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="text-3xl font-bold tracking-tight text-[#101010] tabular-nums">
                    ₹{pack.amountInr}
                  </span>
                  <span className="font-mono text-xs text-[#646464]">/ {pack.minutesLabel}</span>
                </div>
                <ul className="mt-4 space-y-2 border-t border-[#C5C0B8] pt-4 text-xs text-[#101010]">
                  {pack.perks.map((perk) => (
                    <li key={perk} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FF4800]" aria-hidden="true" />
                      <span>{perk}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                disabled={busyPack !== null}
                onClick={() => void handleBuy(pack)}
                className={`mt-6 w-full px-4 py-2.5 text-xs font-semibold uppercase tracking-wider transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4800] ${
                  pack.badge
                    ? "bg-[#FF4800] text-white hover:bg-[#E04000]"
                    : "border border-[#101010] bg-transparent text-[#101010] hover:bg-[#101010] hover:text-white"
                }`}
              >
                {busyPack === pack.id ? "Opening Razorpay…" : `Pay ₹${pack.amountInr}`}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
