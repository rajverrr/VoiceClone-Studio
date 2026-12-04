"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Mic,
  Pause,
  Play,
  ShieldCheck,
  Volume2,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { buildDemoPreviewWavUrl } from "../lib/audio/demoSpeech";
import { CREDIT_PACKS } from "../lib/packs";
import { BrandMark } from "./BrandMark";
import { InteractivePlayground } from "./InteractivePlayground";
import { LegalModal, type LegalDocKind } from "./LegalModal";
import { Navbar } from "./Navbar";

export interface FaqItem {
  question: string;
  answer: string;
}

interface LandingExperienceProps {
  faqs: FaqItem[];
}

const VOICE_SHOWCASE_ITEMS = [
  {
    id: "vs-rohan",
    name: "Rohan",
    role: "Documentary & Long-Form",
    desc: "Measured baritone pacing ideal for essays, films, and technical walkthroughs.",
    image: "/images/voice-showcase-1.jpg",
    sampleText:
      "Every detail matters when human cadence carries the story forward cleanly.",
    pitchHz: 116,
  },
  {
    id: "vs-meera",
    name: "Meera",
    role: "Editorial & Podcast Host",
    desc: "Warm, articulate delivery crafted for interviews, stories, and bilingual narration.",
    image: "/images/usecase-educator.jpg",
    sampleText:
      "Speak naturally once and carry your authentic tone across every episode.",
    pitchHz: 172,
  },
  {
    id: "vs-arjun",
    name: "Arjun",
    role: "Broadcast & Conversational",
    desc: "Crisp studio presence tuned for reels, product launches, and spoken explainers.",
    image: "/images/usecase-podcast.jpg",
    sampleText:
      "Keep your natural accent intact while revising scripts directly in text.",
    pitchHz: 138,
  },
  {
    id: "vs-abstract-1",
    name: "Studio Waveform 04",
    role: "Neutral Explainer Profile",
    desc: "Balanced midrange clarity for educational modules and software walkthroughs.",
    image: null,
    sampleText:
      "Clear articulation with natural sentence pauses and studio room tone.",
    pitchHz: 152,
  },
  {
    id: "vs-abstract-2",
    name: "Studio Waveform 05",
    role: "Deep Narrative Cadence",
    desc: "Calm, unhurried storytelling profile for trailers and audiobook chapters.",
    image: null,
    sampleText:
      "Mastered twenty-four kilohertz synthesis ready for immediate export.",
    pitchHz: 108,
  },
] as const;

const USE_CASE_GROUPS = [
  {
    audience: "Content creators & Podcasters",
    headline: "Fix takes in text without setting up the mic twice.",
    copy: "Record your clean reference once. Whenever a script line changes before publishing, update the words and render matching audio in your exact accent.",
    image: "/images/usecase-podcast.jpg",
    alt: "Podcaster speaking into a dark studio microphone wearing headphones",
    tags: ["Content creators", "Podcasters"],
  },
  {
    audience: "Filmmakers & Game developers",
    headline: "Bridge post-production ADR and character dialogue.",
    copy: "Prototype branching scenes, temp tracks, and director cut dialogue with authorized performers before locking final studio sessions.",
    image: "/images/usecase-studio.jpg",
    alt: "Sound designer adjusting an analog mixing console in a monochrome studio",
    tags: ["Filmmakers", "Game developers"],
  },
  {
    audience: "Educators & Businesses",
    headline: "Keep training and courses current as products evolve.",
    copy: "Refresh product walkthroughs, onboarding videos, and technical lectures smoothly without re-recording hours of earlier material.",
    image: "/images/usecase-educator.jpg",
    alt: "Educator at a bright minimalist desk with studio microphone and notebook",
    tags: ["Educators", "Businesses"],
  },
] as const;

const HERO_WAVE_BARS = [24, 42, 68, 52, 86, 62, 95, 48, 74, 88, 54, 66, 38, 76, 58, 32];

export function LandingExperience({ faqs }: LandingExperienceProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const showcaseAudioRef = useRef<HTMLAudioElement | null>(null);
  const showcaseUrlRef = useRef<string | null>(null);

  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null);
  const [productTab, setProductTab] = useState<"clone" | "tts">("clone");
  const [legalDoc, setLegalDoc] = useState<LegalDocKind>(null);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;

    const lenis = new Lenis({ duration: 1.0, smoothWheel: true });
    let rafId = 0;
    const raf = (t: number) => {
      lenis.raf(t);
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);

    gsap.registerPlugin(ScrollTrigger);
    const ctx = gsap.context(() => {
      gsap.from(".hero-enter", {
        y: 10,
        duration: 0.4,
        stagger: 0.05,
        ease: "power2.out",
        clearProps: "transform",
      });

      gsap.utils.toArray<HTMLElement>(".section-reveal").forEach((el) => {
        gsap.from(el, {
          y: 14,
          duration: 0.45,
          ease: "power2.out",
          clearProps: "transform",
          scrollTrigger: { trigger: el, start: "top 90%", once: true },
        });
      });
    }, rootRef);

    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
      ctx.revert();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (showcaseUrlRef.current) URL.revokeObjectURL(showcaseUrlRef.current);
    };
  }, []);

  function handlePlayShowcase(item: (typeof VOICE_SHOWCASE_ITEMS)[number]) {
    if (playingVoiceId === item.id) {
      showcaseAudioRef.current?.pause();
      setPlayingVoiceId(null);
      return;
    }
    if (showcaseUrlRef.current) URL.revokeObjectURL(showcaseUrlRef.current);
    const url = buildDemoPreviewWavUrl(item.sampleText, item.pitchHz);
    showcaseUrlRef.current = url;
    if (showcaseAudioRef.current) {
      showcaseAudioRef.current.src = url;
      void showcaseAudioRef.current.play();
      setPlayingVoiceId(item.id);
    }
  }

  function scrollCarousel(dir: -1 | 1) {
    if (!carouselRef.current) return;
    carouselRef.current.scrollBy({ left: dir * 320, behavior: "smooth" });
  }

  return (
    <div ref={rootRef} className="landing-lumen min-h-screen overflow-x-hidden bg-[#FAF8F5] text-[#111111]">
      <audio
        ref={showcaseAudioRef}
        onEnded={() => setPlayingVoiceId(null)}
        onPause={() => setPlayingVoiceId(null)}
        className="hidden"
      />

      <Navbar />

      <main className="overflow-x-hidden">
        {/* 1. HUMAN-CENTERED HERO */}
        <section className="border-b border-[#E5E1DB]">
          <div className="mx-auto grid max-w-[1320px] items-center gap-10 px-5 py-10 sm:px-8 sm:py-16 lg:grid-cols-12 lg:py-20">
            <div className="min-w-0 lg:col-span-6">
              <h1 className="hero-enter text-balance text-4xl font-semibold leading-[1.02] tracking-[-0.045em] text-[#111111] sm:text-6xl lg:text-[68px]">
                Create human-like voices with{" "}
                <span className="font-serif-editorial italic font-normal text-[#FF4800]">
                  studio precision.
                </span>
              </h1>

              <p className="hero-enter mt-6 max-w-lg text-base leading-relaxed text-[#666666] sm:text-[17px]">
                Clone authorized voices from any short clip, preserve natural tone and regional accent, and render crisp 24&nbsp;kHz narration in seconds.
              </p>

              <div className="hero-enter mt-8 flex flex-wrap items-center gap-3.5">
                <Link
                  href="/studio/voice-lab"
                  className="group inline-flex items-center gap-2 rounded-xl bg-[#FF4800] px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#E63F00]"
                >
                  <span>Try Voice Lab</span>
                  <ArrowUpRight
                    className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    aria-hidden="true"
                  />
                </Link>

                <a
                  href="#demo"
                  className="inline-flex items-center gap-2 rounded-xl border border-[#E5E1DB] bg-[#FFFFFF] px-6 py-3.5 text-sm font-semibold text-[#111111] transition-colors hover:border-[#111111]"
                >
                  <Play className="h-3.5 w-3.5 fill-current text-[#FF4800]" aria-hidden="true" />
                  <span>Try Interactive Demo</span>
                </a>
              </div>

              <div className="hero-enter mt-8 flex flex-wrap items-center gap-6 text-xs text-[#666666]">
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-[#FF4800]" /> 60 seconds free on signup
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-[#FF4800]" /> WAV &amp; MP3 export
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-[#FF4800]" /> Consent-verified workflow
                </span>
              </div>
            </div>

            {/* Right: Monochrome Human Portrait + Subtle Orange Sound-Wave Overlay */}
            <div className="hero-enter min-w-0 lg:col-span-6">
              <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-[#141414]">
                <Image
                  src="/images/creator-headphones.jpg"
                  alt="Monochrome portrait of a creator wearing studio headphones"
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  className="object-cover object-center"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#141414]/80 via-transparent to-transparent" />

                {/* Subtle Sound-Wave Strip */}
                <div className="absolute bottom-5 left-5 right-5 flex items-center justify-between gap-4 rounded-xl bg-[#141414]/90 px-4 py-3 text-white backdrop-blur-xs">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FF4800] text-white">
                      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <div className="text-xs">
                      <div className="font-medium">24 kHz Voice Synthesis</div>
                      <div className="text-[11px] text-[#9C9790]">Accent &amp; cadence preserved</div>
                    </div>
                  </div>
                  <div className="flex h-6 items-end gap-[3px]" aria-hidden="true">
                    {HERO_WAVE_BARS.map((h, i) => (
                      <span
                        key={i}
                        style={{ height: `${h}%` }}
                        className={`w-[2.5px] rounded-full ${
                          i < 9 ? "bg-[#FF4800]" : "bg-white/35"
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. INTERACTIVE PRODUCT DEMO DIRECTLY BENEATH HERO */}
        <InteractivePlayground />

        {/* 3. HORIZONTALLY BROWSABLE VOICE SHOWCASE */}
        <section id="voices" className="section-reveal border-y border-[#E5E1DB] bg-[#FFFFFF] py-16 sm:py-24">
          <div className="mx-auto max-w-[1320px] px-5 sm:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-3xl font-semibold tracking-[-0.03em] text-[#111111] sm:text-4xl">
                  Voices crafted for{" "}
                  <span className="font-serif-editorial italic font-normal text-[#FF4800]">
                    real stories.
                  </span>
                </h2>
                <p className="mt-2 max-w-xl text-sm text-[#666666]">
                  Preview acoustic character styles below, or clone your own authorized voice profile in Voice Lab.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => scrollCarousel(-1)}
                  aria-label="Scroll voices left"
                  className="rounded-full border border-[#E5E1DB] bg-[#FAF8F5] p-2.5 text-[#111111] transition-colors hover:border-[#111111]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollCarousel(1)}
                  aria-label="Scroll voices right"
                  className="rounded-full border border-[#E5E1DB] bg-[#FAF8F5] p-2.5 text-[#111111] transition-colors hover:border-[#111111]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div
              ref={carouselRef}
              className="mt-8 flex snap-x snap-mandatory gap-5 overflow-x-auto pb-4"
            >
              {VOICE_SHOWCASE_ITEMS.map((item) => {
                const isPlaying = playingVoiceId === item.id;
                return (
                  <article
                    key={item.id}
                    className="w-[272px] shrink-0 snap-start overflow-hidden rounded-2xl border border-[#E5E1DB] bg-[#FAF8F5] sm:w-[320px]"
                  >
                    <div className="relative h-44 w-full bg-[#141414]">
                      {item.image ? (
                        <Image
                          src={item.image}
                          alt={item.name}
                          fill
                          sizes="320px"
                          className="object-cover"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center gap-1.5 px-8">
                          {HERO_WAVE_BARS.map((h, idx) => (
                            <span
                              key={idx}
                              style={{ height: `${h * 0.65}%` }}
                              className={`w-1.5 rounded-full ${
                                idx % 3 === 0 ? "bg-[#FF4800]" : "bg-white/40"
                              }`}
                            />
                          ))}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => handlePlayShowcase(item)}
                        aria-label={isPlaying ? `Pause ${item.name}` : `Play ${item.name}`}
                        className="absolute bottom-3 right-3 flex h-10 w-10 items-center justify-center rounded-full bg-[#FF4800] text-white shadow-md transition-transform hover:scale-105"
                      >
                        {isPlaying ? (
                          <Pause className="h-4 w-4 fill-current" />
                        ) : (
                          <Play className="ml-0.5 h-4 w-4 fill-current" />
                        )}
                      </button>
                    </div>

                    <div className="p-5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-base font-semibold text-[#111111]">{item.name}</h3>
                        <span className="font-mono text-[10px] text-[#666666]">DEMO</span>
                      </div>
                      <div className="mt-0.5 text-xs font-medium text-[#FF4800]">{item.role}</div>
                      <p className="mt-2 text-xs leading-relaxed text-[#666666]">{item.desc}</p>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. PRODUCT SHOWCASE — INTERACTIVE STUDIO PREVIEWS */}
        <section className="section-reveal py-16 sm:py-24">
          <div className="mx-auto max-w-[1320px] px-5 sm:px-8">
            <div className="grid items-center gap-10 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <h2 className="text-3xl font-semibold tracking-[-0.03em] text-[#111111] sm:text-4xl">
                  One studio for cloning and{" "}
                  <span className="font-serif-editorial italic font-normal text-[#FF4800]">
                    long-form speech.
                  </span>
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-[#666666]">
                  Switch effortlessly between recording a voice profile and writing multi-paragraph scripts with natural scene pauses.
                </p>

                <div className="mt-6 space-y-2.5">
                  <button
                    type="button"
                    onClick={() => setProductTab("clone")}
                    className={`w-full rounded-2xl border p-4 text-left transition-colors ${
                      productTab === "clone"
                        ? "border-[#111111] bg-[#FFFFFF]"
                        : "border-[#E5E1DB] bg-transparent hover:bg-[#FFFFFF]/60"
                    }`}
                  >
                    <div className="text-sm font-semibold text-[#111111]">
                      Voice Lab — Clone &amp; Trim
                    </div>
                    <p className="mt-1 text-xs text-[#666666]">
                      Drag-and-drop video or audio, capture via mic, mark exact trim points, and verify speaker consent.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setProductTab("tts")}
                    className={`w-full rounded-2xl border p-4 text-left transition-colors ${
                      productTab === "tts"
                        ? "border-[#111111] bg-[#FFFFFF]"
                        : "border-[#E5E1DB] bg-transparent hover:bg-[#FFFFFF]/60"
                    }`}
                  >
                    <div className="text-sm font-semibold text-[#111111]">
                      Text to Speech — Writing First
                    </div>
                    <p className="mt-1 text-xs text-[#666666]">
                      Distraction-free script editor with autosaved projects, live duration estimates, and WaveSurfer playback.
                    </p>
                  </button>
                </div>
              </div>

              {/* Live Interactive Product Preview Window */}
              <div className="lg:col-span-7">
                <div className="overflow-hidden rounded-2xl border border-[#E5E1DB] bg-[#FFFFFF] shadow-[0_12px_36px_rgba(17,17,17,0.05)]">
                  <div className="flex items-center justify-between border-b border-[#E5E1DB] bg-[#FAF8F5] px-5 py-3">
                    <span className="text-xs font-medium text-[#111111]">
                      {productTab === "clone" ? "VoiceClone-Studio — Voice Lab" : "VoiceClone-Studio — Text to Speech"}
                    </span>
                    <Link
                      href={productTab === "clone" ? "/studio/voice-lab" : "/studio/tts"}
                      className="text-xs font-semibold text-[#FF4800] hover:underline"
                    >
                      Open Live Workspace →
                    </Link>
                  </div>

                  {productTab === "clone" ? (
                    <div className="grid gap-5 p-6 sm:grid-cols-2">
                      <div className="rounded-xl border border-[#E5E1DB] bg-[#FAF8F5] p-4">
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#111111]">
                          <Mic className="h-4 w-4 text-[#FF4800]" />
                          1. Reference Capture
                        </div>
                        <div className="mt-3 flex h-14 items-center justify-center gap-1 rounded-lg bg-[#141414] px-4">
                          {HERO_WAVE_BARS.slice(0, 12).map((h, i) => (
                            <span
                              key={i}
                              style={{ height: `${h * 0.55}%` }}
                              className="w-1 rounded-full bg-[#FF4800]"
                            />
                          ))}
                        </div>
                        <p className="mt-3 text-xs text-[#666666]">
                          Auto-selects cleanest 10s speech window and transcribes verbatim via Whisper.
                        </p>
                      </div>

                      <div className="rounded-xl border border-[#E5E1DB] bg-[#FAF8F5] p-4">
                        <div className="text-xs font-semibold text-[#111111]">
                          2. Consent &amp; Export
                        </div>
                        <div className="mt-3 space-y-2 text-xs text-[#666666]">
                          <div className="flex items-center gap-2">
                            <ShieldCheck className="h-4 w-4 text-[#FF4800]" />
                            Explicit ownership verified
                          </div>
                          <div className="rounded-lg border border-[#E5E1DB] bg-[#FFFFFF] px-3 py-2 font-mono text-[11px] text-[#111111]">
                            24 kHz WAV · 192 kbps MP3
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4 p-6">
                      <div className="rounded-xl border border-[#E5E1DB] bg-[#FAF8F5] p-4">
                        <div className="flex items-center justify-between text-xs text-[#666666]">
                          <span className="font-medium text-[#111111]">Untitled Script</span>
                          <span>Auto Saved</span>
                        </div>
                        <p className="mt-3 text-sm leading-relaxed text-[#111111]">
                          “Most creators spend three hours re-recording a sixty-second intro because one word felt off. Edit your script in text instead.”
                        </p>
                      </div>
                      <div className="flex items-center justify-between rounded-xl bg-[#141414] px-4 py-3 text-xs text-white">
                        <span>Generated Output · 0:22</span>
                        <span className="font-mono text-[#FF4800]">WAV / MP3 Ready</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 5. HOW IT WORKS: RECORD. CLONE. CREATE. */}
        <section id="how-it-works" className="section-reveal border-y border-[#E5E1DB] bg-[#F2EEE9]/70 py-16 sm:py-24">
          <div className="mx-auto max-w-[1320px] px-5 sm:px-8">
            <div className="max-w-xl">
              <h2 className="text-3xl font-semibold tracking-[-0.03em] text-[#111111] sm:text-4xl">
                Record. Clone.{" "}
                <span className="font-serif-editorial italic font-normal text-[#FF4800]">
                  Create.
                </span>
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-[#666666]">
                Three straightforward steps built around explicit voice ownership and speaker consent.
              </p>
            </div>

            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {[
                {
                  step: "01",
                  title: "Record",
                  body: "Capture 8–15 seconds directly with your microphone or upload an authorized MP4, MOV, WAV, MP3, or M4A clip.",
                },
                {
                  step: "02",
                  title: "Clone",
                  body: "Confirm speaker consent, let Whisper transcribe your reference verbatim, and lock in your voice profile.",
                },
                {
                  step: "03",
                  title: "Create",
                  body: "Write scripts with natural scene pauses in English, Hindi, or Hinglish and export mastered WAV & MP3 tracks.",
                },
              ].map((s) => (
                <article
                  key={s.step}
                  className="flex flex-col justify-between rounded-2xl border border-[#E5E1DB] bg-[#FFFFFF] p-7"
                >
                  <div>
                    <span className="font-mono text-xs font-semibold text-[#FF4800]">
                      {s.step}
                    </span>
                    <h3 className="mt-3 text-xl font-semibold text-[#111111]">{s.title}</h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-[#666666]">{s.body}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 6. USE CASES — ASYMMETRIC EDITORIAL SECTIONS */}
        <section id="use-cases" className="section-reveal py-16 sm:py-24">
          <div className="mx-auto max-w-[1320px] px-5 sm:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-3xl font-semibold tracking-[-0.03em] text-[#111111] sm:text-4xl">
                  Built for teams who care about{" "}
                  <span className="font-serif-editorial italic font-normal text-[#FF4800]">
                    every word.
                  </span>
                </h2>
              </div>
              <Link
                href="/studio"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111111] hover:text-[#FF4800]"
              >
                Open Studio <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="mt-10 space-y-12">
              {USE_CASE_GROUPS.map((group, idx) => (
                <div
                  key={group.audience}
                  className="grid items-center gap-8 rounded-2xl border border-[#E5E1DB] bg-[#FFFFFF] p-5 sm:p-8 lg:grid-cols-12"
                >
                  <div
                    className={`relative aspect-[16/10] overflow-hidden rounded-xl bg-[#141414] lg:col-span-6 ${
                      idx % 2 === 1 ? "lg:order-2" : ""
                    }`}
                  >
                    <Image
                      src={group.image}
                      alt={group.alt}
                      fill
                      sizes="(max-width: 1024px) 100vw, 50vw"
                      className="object-cover"
                    />
                  </div>

                  <div className={`lg:col-span-6 ${idx % 2 === 1 ? "lg:order-1" : ""}`}>
                    <div className="flex flex-wrap gap-2">
                      {group.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-lg bg-[#F2EEE9] px-3 py-1 text-xs font-medium text-[#111111]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                    <h3 className="mt-4 text-2xl font-semibold tracking-tight text-[#111111] sm:text-3xl">
                      {group.headline}
                    </h3>
                    <p className="mt-3 text-sm leading-relaxed text-[#666666]">{group.copy}</p>
                    <Link
                      href="/studio/voice-lab"
                      className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF4800] hover:underline"
                    >
                      Try this workflow in Voice Lab <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 7. PRICING */}
        <section id="pricing" className="section-reveal border-y border-[#E5E1DB] bg-[#FFFFFF] py-16 sm:py-24">
          <div className="mx-auto max-w-[1320px] px-5 sm:px-8">
            <div className="max-w-xl">
              <h2 className="text-3xl font-semibold tracking-[-0.03em] text-[#111111] sm:text-4xl">
                Pay only for the minutes{" "}
                <span className="font-serif-editorial italic font-normal text-[#FF4800]">
                  you render.
                </span>
              </h2>
              <p className="mt-2.5 text-sm text-[#666666]">
                Start with 60 free seconds on signup. Credits never expire and failed jobs refund automatically.
              </p>
            </div>

            <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
              <div className="flex flex-col justify-between rounded-2xl border border-[#E5E1DB] bg-[#FAF8F5] p-6">
                <div>
                  <div className="text-sm font-semibold text-[#111111]">Free Trial</div>
                  <div className="mt-3 text-3xl font-bold tabular-nums">₹0</div>
                  <div className="mt-1 text-xs font-medium text-[#FF4800]">60 seconds free</div>
                  <p className="mt-4 text-xs leading-relaxed text-[#666666]">
                    Included automatically on signup to test cloning, transcription, and WAV/MP3 export.
                  </p>
                </div>
                <Link
                  href="/signup"
                  className="mt-6 rounded-xl border border-[#E5E1DB] bg-[#FFFFFF] py-2.5 text-center text-xs font-semibold text-[#111111] transition-colors hover:border-[#111111]"
                >
                  Claim 60s Free
                </Link>
              </div>

              {CREDIT_PACKS.map((pack) => (
                <div
                  key={pack.id}
                  className={`flex flex-col justify-between rounded-2xl border p-6 ${
                    pack.badge
                      ? "border-[#141414] bg-[#141414] text-white"
                      : "border-[#E5E1DB] bg-[#FAF8F5] text-[#111111]"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold">{pack.name}</span>
                      {pack.badge && (
                        <span className="rounded-md bg-[#FF4800] px-2 py-0.5 text-[10px] font-semibold text-white">
                          {pack.badge}
                        </span>
                      )}
                    </div>
                    <div className="mt-3 text-3xl font-bold tabular-nums">₹{pack.amountInr}</div>
                    <div className="mt-1 text-xs font-medium text-[#FF4800]">
                      {pack.minutesLabel}
                    </div>
                    <ul
                      className={`mt-4 space-y-2 text-xs ${
                        pack.badge ? "text-[#D0CBC3]" : "text-[#666666]"
                      }`}
                    >
                      {pack.perks.map((perk) => (
                        <li key={perk} className="flex items-center gap-2">
                          <Check className="h-3.5 w-3.5 shrink-0 text-[#FF4800]" />
                          {perk}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Link
                    href="/studio"
                    className={`mt-6 rounded-xl py-2.5 text-center text-xs font-semibold transition-colors ${
                      pack.badge
                        ? "bg-[#FF4800] text-white hover:bg-[#E63F00]"
                        : "border border-[#E5E1DB] bg-[#FFFFFF] text-[#111111] hover:border-[#111111]"
                    }`}
                  >
                    Open Studio
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 8. FAQ */}
        <section id="faq" className="section-reveal py-16 sm:py-24">
          <div className="mx-auto max-w-[1320px] px-5 sm:px-8">
            <div className="grid gap-10 lg:grid-cols-12">
              <div className="lg:col-span-4">
                <h2 className="text-3xl font-semibold tracking-[-0.03em] text-[#111111]">
                  Frequently asked questions
                </h2>
                <p className="mt-2.5 text-sm text-[#666666]">
                  Details on voice cloning, audio formats, supported languages, and speaker consent.
                </p>
              </div>

              <div className="divide-y divide-[#E5E1DB] border-y border-[#E5E1DB] lg:col-span-8">
                {faqs.map((faq) => (
                  <details key={faq.question} className="group py-5">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-[#111111] sm:text-base">
                      <span>{faq.question}</span>
                      <span className="text-lg text-[#FF4800] transition-transform group-open:rotate-45">
                        +
                      </span>
                    </summary>
                    <p className="mt-3 text-sm leading-relaxed text-[#666666]">{faq.answer}</p>
                  </details>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 9. FINAL CALL TO ACTION */}
        <section className="section-reveal border-t border-[#E5E1DB] bg-[#141414] py-16 text-white sm:py-24">
          <div className="mx-auto flex max-w-[1320px] flex-col items-start justify-between gap-8 px-5 sm:px-8 lg:flex-row lg:items-center">
            <div className="max-w-xl">
              <h2 className="text-3xl font-semibold tracking-[-0.03em] sm:text-5xl">
                Ready to hear your own voice in{" "}
                <span className="font-serif-editorial italic font-normal text-[#FF4800]">
                  VoiceClone-Studio?
                </span>
              </h2>
              <p className="mt-3 text-sm text-[#A09D96]">
                Create your free account and claim 60 seconds of studio synthesis today.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/signup"
                className="inline-flex items-center gap-2 rounded-xl bg-[#FF4800] px-6 py-3.5 text-sm font-semibold text-white hover:bg-[#E63F00]"
              >
                Get Started Free <ArrowUpRight className="h-4 w-4" />
              </Link>
              <Link
                href="/login"
                className="rounded-xl border border-[#333333] px-6 py-3.5 text-sm font-semibold text-white hover:border-white"
              >
                Log in
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#262626] bg-[#141414] text-[#9C9790]">
        <div className="mx-auto flex max-w-[1320px] flex-col justify-between gap-6 px-5 py-10 sm:px-8 lg:flex-row lg:items-center">
          <div className="flex items-center gap-2.5 text-white">
            <BrandMark className="h-5 w-7" />
            <span className="text-base font-semibold tracking-[-0.03em]">voiceclone-studio.</span>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs">
            <Link href="/studio" className="hover:text-white">
              Voice Lab
            </Link>
            {(["pricing", "privacy", "terms", "refunds", "contact"] as const).map((doc) => (
              <button
                key={doc}
                type="button"
                onClick={() => setLegalDoc(doc)}
                className="capitalize transition-colors hover:text-white"
              >
                {doc === "refunds" ? "Refund Policy" : doc}
              </button>
            ))}
            <span>&copy; {new Date().getFullYear()} VoiceClone-Studio</span>
          </div>
        </div>
      </footer>

      <LegalModal doc={legalDoc} onClose={() => setLegalDoc(null)} />
    </div>
  );
}
