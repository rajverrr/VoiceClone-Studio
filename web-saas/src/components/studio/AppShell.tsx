"use client";

import { CheckCircle2, AlertCircle, Info } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { LegalModal } from "../LegalModal";
import { PricingModal } from "../PricingModal";
import { AuthScreen } from "./AuthScreen";
import { CommandPalette } from "./CommandPalette";
import { LoadingSkeleton } from "./LoadingSkeleton";
import { PersistentAudioPlayer } from "./PersistentAudioPlayer";
import { Sidebar } from "./Sidebar";
import { useStudio } from "./StudioContext";
import { Topbar } from "./Topbar";

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    session,
    authChecked,
    pricingOpen,
    setPricingOpen,
    setCreditsSeconds,
    legalDoc,
    setLegalDoc,
    toast,
  } = useStudio();
  const [mobileOpen, setMobileOpen] = useState(false);

  if (!authChecked) {
    return (
      <div className="studio-lumen min-h-screen bg-[var(--bg-primary)] p-8">
        <div className="mx-auto max-w-5xl">
          <LoadingSkeleton rows={3} />
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="studio-lumen min-h-screen">
        <AuthScreen defaultMode="signin" redirectAfter="/studio" />
      </div>
    );
  }

  return (
    <div className="studio-lumen flex min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <Sidebar mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onOpenMobileNav={() => setMobileOpen(true)} />

        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-7 sm:px-8 sm:py-9">
          {children}
        </main>

        <PersistentAudioPlayer />

        <footer className="border-t border-[var(--border-light)] px-6 py-4 text-xs text-[var(--text-secondary)]">
          <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4">
            <span className="font-mono text-[11px]">VoiceClone-Studio · 24 kHz Voice Synthesis</span>
            <div className="flex flex-wrap items-center gap-4">
              <Link href="/" className="hover:text-[var(--text-primary)]">
                Home
              </Link>
              {(["pricing", "privacy", "terms", "refunds", "contact"] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setLegalDoc(d)}
                  className="capitalize hover:text-[var(--text-primary)]"
                >
                  {d === "refunds" ? "Refund Policy" : d}
                </button>
              ))}
            </div>
          </div>
        </footer>
      </div>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-xl border border-[#333333] bg-[#141414] px-4 py-2.5 text-xs font-medium text-[#FAF7F2] shadow-xl"
        >
          {toast.kind === "success" && <CheckCircle2 className="h-4 w-4 text-[#27865A]" />}
          {toast.kind === "error" && <AlertCircle className="h-4 w-4 text-[#D64545]" />}
          {toast.kind === "info" && <Info className="h-4 w-4 text-[#FF4800]" />}
          <span>{toast.msg}</span>
        </div>
      )}

      <CommandPalette />
      <PricingModal
        open={pricingOpen}
        onClose={() => setPricingOpen(false)}
        userEmail={session.user.email || ""}
        onCreditsUpdated={(c) => setCreditsSeconds(c)}
      />
      <LegalModal doc={legalDoc} onClose={() => setLegalDoc(null)} />
    </div>
  );
}
