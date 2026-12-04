"use client";

import {
  AudioWaveform,
  FileAudio,
  FolderKanban,
  History,
  LayoutGrid,
  Library,
  Mic,
  Search,
  Settings,
  Sparkles,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useStudio } from "./StudioContext";

interface CommandItem {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: typeof LayoutGrid;
  run: () => void;
}

export function CommandPalette() {
  const router = useRouter();
  const {
    commandOpen,
    setCommandOpen,
    voices,
    projects,
    jobs,
    setDraftVoiceId,
    setDraftScript,
    setDraftLanguage,
    setDraftTitle,
    setActiveProjectId,
    setPricingOpen,
  } = useStudio();

  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (commandOpen) {
      setQuery("");
      setCursor(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [commandOpen]);

  const items = useMemo<CommandItem[]>(() => {
    const pages: CommandItem[] = [
      { id: "p-overview", group: "Pages", label: "Overview", hint: "Studio Home", icon: LayoutGrid, run: () => router.push("/studio") },
      { id: "p-voicelab", group: "Pages", label: "Voice Lab", hint: "Clone & Synthesize", icon: Mic, run: () => router.push("/studio/voice-lab") },
      { id: "p-tts", group: "Pages", label: "Text to Speech", hint: "Script Narration", icon: AudioWaveform, run: () => router.push("/studio/tts") },
      { id: "p-voices", group: "Pages", label: "Voice Library", hint: "Saved Voices", icon: Library, run: () => router.push("/studio/voices") },
      { id: "p-projects", group: "Pages", label: "Projects", hint: "Script Workspace", icon: FolderKanban, run: () => router.push("/studio/projects") },
      { id: "p-history", group: "Pages", label: "Generation History", hint: "Audio Archive", icon: History, run: () => router.push("/studio/history") },
      { id: "p-settings", group: "Pages", label: "Settings", hint: "Account & Appearance", icon: Settings, run: () => router.push("/studio/settings") },
      { id: "a-upgrade", group: "Actions", label: "Buy Minutes / Upgrade", hint: "Credit Packs", icon: Sparkles, run: () => setPricingOpen(true) },
    ];

    const voiceItems: CommandItem[] = voices.map((v) => ({
      id: `v-${v.id}`,
      group: "Voices",
      label: v.name,
      hint: "Use in Text to Speech",
      icon: Mic,
      run: () => {
        setDraftVoiceId(v.id);
        router.push("/studio/tts");
      },
    }));

    const projectItems: CommandItem[] = projects.map((p) => ({
      id: `pr-${p.id}`,
      group: "Projects",
      label: p.title,
      hint: `${p.language} project`,
      icon: FolderKanban,
      run: () => {
        setActiveProjectId(p.id);
        setDraftTitle(p.title);
        setDraftScript(p.script);
        setDraftLanguage(p.language);
        router.push("/studio/tts");
      },
    }));

    const jobItems: CommandItem[] = jobs.slice(0, 6).map((j) => ({
      id: `j-${j.id}`,
      group: "Generated Audio",
      label: j.script.slice(0, 48) + (j.script.length > 48 ? "…" : ""),
      hint: `${j.status} · ${j.language}`,
      icon: FileAudio,
      run: () => router.push("/studio/history"),
    }));

    const all = [...pages, ...voiceItems, ...projectItems, ...jobItems];
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (i) =>
        i.label.toLowerCase().includes(q) ||
        i.group.toLowerCase().includes(q) ||
        (i.hint && i.hint.toLowerCase().includes(q)),
    );
  }, [
    query,
    voices,
    projects,
    jobs,
    router,
    setPricingOpen,
    setDraftVoiceId,
    setActiveProjectId,
    setDraftTitle,
    setDraftScript,
    setDraftLanguage,
  ]);

  useEffect(() => {
    if (!commandOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setCommandOpen(false);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setCursor((c) => Math.min(items.length - 1, c + 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setCursor((c) => Math.max(0, c - 1));
      } else if (e.key === "Enter" && items[cursor]) {
        e.preventDefault();
        items[cursor].run();
        setCommandOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [commandOpen, items, cursor, setCommandOpen]);

  if (!commandOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onClick={() => setCommandOpen(false)}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 px-4 pt-[12vh] backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-[var(--border-light)] bg-[var(--bg-elevated)] shadow-2xl"
      >
        <div className="flex items-center gap-3 border-b border-[var(--border-light)] px-4 py-3.5">
          <Search className="h-4 w-4 text-[#FF4800]" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setCursor(0);
            }}
            placeholder="Search pages, saved voices, projects, history…"
            className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setCommandOpen(false)}
            aria-label="Close command palette"
            className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {items.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--text-secondary)]">
              No matching studio items found.
            </div>
          ) : (
            items.map((item, idx) => {
              const Icon = item.icon;
              const selected = idx === cursor;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setCursor(idx)}
                  onClick={() => {
                    item.run();
                    setCommandOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs transition-colors ${
                    selected
                      ? "bg-[#141414] text-[#FAF7F2]"
                      : "text-[var(--text-primary)] hover:bg-[var(--bg-secondary)]"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        selected ? "text-[#FF4800]" : "text-[var(--text-secondary)]"
                      }`}
                    />
                    <span className="truncate font-medium">{item.label}</span>
                  </span>
                  <span
                    className={`ml-3 shrink-0 font-mono text-[10px] uppercase ${
                      selected ? "text-[#9C9790]" : "text-[var(--text-secondary)]"
                    }`}
                  >
                    {item.hint || item.group}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
