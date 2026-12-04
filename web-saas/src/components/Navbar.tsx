"use client";

import type { Session } from "@supabase/supabase-js";
import {
  ArrowRight,
  ArrowUpRight,
  AudioWaveform,
  BookOpen,
  Briefcase,
  ChevronDown,
  Clock,
  Film,
  Gamepad2,
  GraduationCap,
  HelpCircle,
  Library,
  LogOut,
  Menu,
  Mic,
  Radio,
  ShieldCheck,
  Sparkles,
  Video,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { formatSeconds } from "../lib/packs";
import { supabase } from "../lib/supabase";
import { BrandMark } from "./BrandMark";

type MenuKey = "product" | "solutions" | "resources" | null;

const PRODUCT_ITEMS = [
  {
    href: "/studio/voice-lab",
    title: "Voice Cloning",
    desc: "Replicate authorized voices from a clean 8–15s clip.",
    icon: Mic,
  },
  {
    href: "/studio/tts",
    title: "Text to Speech",
    desc: "Write long scripts and render natural 24 kHz speech.",
    icon: AudioWaveform,
  },
  {
    href: "/studio/voices",
    title: "Voice Library",
    desc: "Save, preview, and reuse your personal voice profiles.",
    icon: Library,
  },
  {
    href: "#demo",
    title: "Interactive Demo",
    desc: "Test voice playback and waveforms directly on this page.",
    icon: Sparkles,
  },
] as const;

const SOLUTIONS_ITEMS = [
  { href: "#use-cases", title: "Content Creators", desc: "Fix takes in text without re-recording.", icon: Video },
  { href: "#use-cases", title: "Filmmakers", desc: "Bridge ADR and post-production dialogue.", icon: Film },
  { href: "#use-cases", title: "Podcasters", desc: "Intros, recaps, and seamless punch-ins.", icon: Radio },
  { href: "#use-cases", title: "Educators", desc: "Update course narration cleanly anytime.", icon: GraduationCap },
  { href: "#use-cases", title: "Businesses", desc: "Consistent training & product demo audio.", icon: Briefcase },
  { href: "#use-cases", title: "Game Developers", desc: "Prototype branching character dialogue.", icon: Gamepad2 },
] as const;

const RESOURCES_ITEMS = [
  { href: "#how-it-works", title: "How It Works", desc: "Record, clone, and create in three steps.", icon: BookOpen },
  { href: "#how-it-works", title: "Voice Consent & Safety", desc: "Mandatory speaker permission workflow.", icon: ShieldCheck },
  { href: "#faq", title: "Technical FAQ", desc: "Formats, languages, and pricing details.", icon: HelpCircle },
] as const;

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [openMenu, setOpenMenu] = useState<MenuKey>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [creditsSeconds, setCreditsSeconds] = useState<number | null>(null);
  const navRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 14);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenu(null);
    };
    document.addEventListener("mousedown", onDocClick);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    client.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = client.auth.onAuthStateChange((_ev, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const client = supabase;
    if (!client || !session?.user) {
      setCreditsSeconds(null);
      return;
    }
    client
      .from("user_profiles")
      .select("credits_seconds")
      .eq("id", session.user.id)
      .single()
      .then(({ data }) => {
        if (data) setCreditsSeconds(data.credits_seconds);
      });
  }, [session?.user?.id]);

  return (
    <header
      ref={navRef}
      onMouseLeave={() => setOpenMenu(null)}
      className={`sticky top-0 z-40 transition-colors duration-200 ${
        scrolled || openMenu
          ? "border-b border-[#E5E1DB] bg-[#FAF8F5]/95 backdrop-blur-md"
          : "border-b border-transparent bg-[#FAF8F5]"
      }`}
    >
      <div className="mx-auto flex max-w-[1320px] items-center justify-between px-5 py-3.5 sm:px-8">
        {/* Left: Brand */}
        <Link
          href="/"
          className="group inline-flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4800]"
        >
          <BrandMark className="h-5 w-7 transition-transform duration-200 group-hover:scale-105" />
          <span className="text-[18px] font-semibold tracking-[-0.03em] text-[#111111]">
            voiceclone-studio.
          </span>
        </Link>

        {/* Centre: Mega Menu Triggers */}
        <nav aria-label="Primary navigation" className="hidden items-center gap-1 lg:flex">
          {(
            [
              { key: "product", label: "Product" },
              { key: "solutions", label: "Solutions" },
              { key: "resources", label: "Resources" },
            ] as const
          ).map((item) => {
            const active = openMenu === item.key;
            return (
              <button
                key={item.key}
                type="button"
                aria-expanded={active}
                onMouseEnter={() => setOpenMenu(item.key)}
                onClick={() => setOpenMenu(active ? null : item.key)}
                className={`inline-flex items-center gap-1 rounded-lg px-3.5 py-2 text-[14px] font-medium transition-colors ${
                  active
                    ? "bg-[#F2EEE9] text-[#111111]"
                    : "text-[#111111]/80 hover:text-[#111111]"
                }`}
              >
                <span>{item.label}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-[#666666] transition-transform duration-150 ${
                    active ? "rotate-180 text-[#FF4800]" : ""
                  }`}
                  aria-hidden="true"
                />
              </button>
            );
          })}

          <a
            href="#pricing"
            onMouseEnter={() => setOpenMenu(null)}
            className="rounded-lg px-3.5 py-2 text-[14px] font-medium text-[#111111]/80 transition-colors hover:text-[#111111]"
          >
            Pricing
          </a>
        </nav>

        {/* Right: Auth / Studio Actions */}
        <div className="hidden items-center gap-3 lg:flex">
          {session ? (
            <>
              {creditsSeconds !== null && (
                <div className="flex items-center gap-1.5 rounded-lg border border-[#E5E1DB] bg-[#FFFFFF] px-3 py-1.5 font-mono text-xs font-medium text-[#111111] tabular-nums">
                  <Clock className="h-3.5 w-3.5 text-[#FF4800]" aria-hidden="true" />
                  {formatSeconds(creditsSeconds)}
                </div>
              )}
              <Link
                href="/studio"
                className="group inline-flex items-center gap-1.5 rounded-xl bg-[#FF4800] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#E63F00]"
              >
                <span>Open Studio</span>
                <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </Link>
              <button
                type="button"
                onClick={() => void supabase?.auth.signOut()}
                aria-label="Sign out"
                className="rounded-xl border border-[#E5E1DB] bg-[#FFFFFF] p-2 text-[#666666] hover:text-[#111111]"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="rounded-lg px-3.5 py-2 text-[14px] font-medium text-[#111111] transition-colors hover:text-[#FF4800]"
              >
                Log in
              </Link>
              <Link
                href="/signup"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#111111] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#FF4800]"
              >
                <span>Get Started</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </>
          )}
        </div>

        {/* Mobile Hamburger */}
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileOpen}
          className="rounded-xl border border-[#E5E1DB] bg-[#FFFFFF] p-2 text-[#111111] lg:hidden"
        >
          {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </div>

      {/* Desktop Mega Menu Dropdown */}
      {openMenu && (
        <div className="hidden border-t border-[#E5E1DB] bg-[#FFFFFF] shadow-lg lg:block">
          <div className="mx-auto grid max-w-[1320px] grid-cols-12 gap-8 px-8 py-7">
            <div className="col-span-8 grid grid-cols-2 gap-3">
              {openMenu === "product" &&
                PRODUCT_ITEMS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.title}
                      href={item.href}
                      onClick={() => setOpenMenu(null)}
                      className="group flex items-start gap-3.5 rounded-xl p-3 transition-colors hover:bg-[#FAF8F5]"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F2EEE9] text-[#FF4800]">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-[#111111] group-hover:text-[#FF4800]">
                          {item.title}
                        </div>
                        <p className="mt-0.5 text-xs text-[#666666]">{item.desc}</p>
                      </div>
                    </Link>
                  );
                })}

              {openMenu === "solutions" &&
                SOLUTIONS_ITEMS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <a
                      key={item.title}
                      href={item.href}
                      onClick={() => setOpenMenu(null)}
                      className="group flex items-start gap-3.5 rounded-xl p-3 transition-colors hover:bg-[#FAF8F5]"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F2EEE9] text-[#111111] group-hover:text-[#FF4800]">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-[#111111] group-hover:text-[#FF4800]">
                          {item.title}
                        </div>
                        <p className="mt-0.5 text-xs text-[#666666]">{item.desc}</p>
                      </div>
                    </a>
                  );
                })}

              {openMenu === "resources" &&
                RESOURCES_ITEMS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <a
                      key={item.title}
                      href={item.href}
                      onClick={() => setOpenMenu(null)}
                      className="group flex items-start gap-3.5 rounded-xl p-3 transition-colors hover:bg-[#FAF8F5]"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F2EEE9] text-[#FF4800]">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-[#111111] group-hover:text-[#FF4800]">
                          {item.title}
                        </div>
                        <p className="mt-0.5 text-xs text-[#666666]">{item.desc}</p>
                      </div>
                    </a>
                  );
                })}
            </div>

            {/* Right Visual Preview Card inside Mega Menu */}
            <div className="col-span-4 flex flex-col justify-between rounded-2xl bg-[#141414] p-5 text-white">
              <div>
                <div className="text-xs font-medium text-[#FF4800]">24 kHz Voice Engine</div>
                <div className="mt-1.5 text-base font-semibold">
                  60 seconds free on signup
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#A09D96]">
                  Upload any clip or record in Voice Lab, review the verbatim transcript, and export WAV &amp; MP3 narration.
                </p>
              </div>
              <Link
                href={session ? "/studio" : "/signup"}
                onClick={() => setOpenMenu(null)}
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF4800] hover:underline"
              >
                {session ? "Go to Studio" : "Try Voice Lab"} <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-[#E5E1DB] bg-[#FFFFFF] px-5 py-5 lg:hidden">
          <div className="space-y-2">
            <a href="#demo" onClick={() => setMobileOpen(false)} className="block py-2 text-sm font-medium">
              Interactive Demo
            </a>
            <a href="#voices" onClick={() => setMobileOpen(false)} className="block py-2 text-sm font-medium">
              Voice Showcase
            </a>
            <a href="#use-cases" onClick={() => setMobileOpen(false)} className="block py-2 text-sm font-medium">
              Use Cases
            </a>
            <a href="#pricing" onClick={() => setMobileOpen(false)} className="block py-2 text-sm font-medium">
              Pricing
            </a>
          </div>
          <div className="mt-4 flex gap-3 border-t border-[#E5E1DB] pt-4">
            {session ? (
              <Link
                href="/studio"
                onClick={() => setMobileOpen(false)}
                className="flex-1 rounded-xl bg-[#FF4800] py-2.5 text-center text-xs font-semibold text-white"
              >
                Open Studio
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 rounded-xl border border-[#E5E1DB] py-2.5 text-center text-xs font-semibold"
                >
                  Log in
                </Link>
                <Link
                  href="/signup"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 rounded-xl bg-[#111111] py-2.5 text-center text-xs font-semibold text-white"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
