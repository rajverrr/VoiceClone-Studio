"use client";

import {
  AudioWaveform,
  Heart,
  LayoutGrid,
  List,
  Mic,
  Pause,
  Play,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { WaveSurferPlayer } from "@/components/WaveSurferPlayer";
import { ConfirmationDialog } from "@/components/studio/ConfirmationDialog";
import { EmptyState } from "@/components/studio/EmptyState";
import { useStudio } from "@/components/studio/StudioContext";
import type { VoiceProfileRow } from "@/lib/supabase";

type FilterTab = "all" | "favourites" | "recent";
type ViewMode = "grid" | "list";
type SortMode = "newest" | "name";

function VoiceAbstractArt({ seed }: { seed: string }) {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  const bars = Array.from({ length: 14 }, (_, i) => {
    const v = Math.abs(Math.sin(hash + i * 1.37));
    return 24 + Math.round(v * 70);
  });

  return (
    <div className="flex h-12 w-12 shrink-0 items-end justify-center gap-[2px] rounded-xl border border-[var(--border-light)] bg-[#141414] p-2">
      {bars.slice(0, 7).map((h, i) => (
        <span
          key={i}
          style={{ height: `${h}%` }}
          className={`w-[2px] rounded-full ${i === 3 ? "bg-[#FF4800]" : "bg-[#FAF7F2]/80"}`}
        />
      ))}
    </div>
  );
}

export default function VoiceLibraryPage() {
  const router = useRouter();
  const {
    voices,
    jobs,
    favouriteVoiceIds,
    toggleFavouriteVoice,
    ensureVoicePreviewUrl,
    setDraftVoiceId,
    renameVoice,
    deleteVoice,
  } = useStudio();

  const [tab, setTab] = useState<FilterTab>("all");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortMode>("newest");
  const [view, setView] = useState<ViewMode>("grid");

  const [playingId, setPlayingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [detailVoice, setDetailVoice] = useState<VoiceProfileRow | null>(null);
  const [detailPreviewUrl, setDetailPreviewUrl] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editTranscript, setEditTranscript] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<VoiceProfileRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const recentRefPaths = useMemo(() => {
    const set = new Set<string>();
    jobs.slice(0, 10).forEach((j) => set.add(j.ref_storage_path));
    return set;
  }, [jobs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return voices
      .filter((v) => {
        if (tab === "favourites" && !favouriteVoiceIds.includes(v.id)) return false;
        if (tab === "recent" && !recentRefPaths.has(v.ref_storage_path)) return false;
        if (
          q &&
          !v.name.toLowerCase().includes(q) &&
          !(v.ref_text || "").toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) =>
        sort === "name"
          ? a.name.localeCompare(b.name)
          : new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      );
  }, [voices, tab, favouriteVoiceIds, recentRefPaths, search, sort]);

  async function handleTogglePreview(voice: VoiceProfileRow) {
    if (playingId === voice.id) {
      audioRef.current?.pause();
      setPlayingId(null);
      return;
    }
    const url = await ensureVoicePreviewUrl(voice);
    if (url && audioRef.current) {
      audioRef.current.src = url;
      await audioRef.current.play();
      setPlayingId(voice.id);
    }
  }

  async function openDrawer(voice: VoiceProfileRow) {
    setDetailVoice(voice);
    setEditName(voice.name);
    setEditTranscript(voice.ref_text || "");
    setDetailPreviewUrl(null);
    const url = await ensureVoicePreviewUrl(voice);
    setDetailPreviewUrl(url);
  }

  async function handleSaveDetails() {
    if (!detailVoice) return;
    setSavingEdit(true);
    const ok = await renameVoice(detailVoice.id, editName, editTranscript);
    setSavingEdit(false);
    if (ok) {
      setDetailVoice({
        ...detailVoice,
        name: editName.trim(),
        ref_text: editTranscript.trim(),
      });
    }
  }

  return (
    <div className="space-y-7">
      <audio
        ref={audioRef}
        onEnded={() => setPlayingId(null)}
        onPause={() => setPlayingId(null)}
        className="hidden"
      />

      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-light)] pb-6">
        <div>
          <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--text-secondary)]">
            04 / VOICE LIBRARY
          </div>
          <h1 className="mt-2 text-4xl font-bold tracking-[-0.04em] sm:text-5xl">
            Find your perfect{" "}
            <span className="font-serif-editorial italic font-normal text-[#FF4800]">
              voice.
            </span>
          </h1>
        </div>

        <Link
          href="/studio/voice-lab"
          className="inline-flex items-center gap-2 rounded-xl bg-[#FF4800] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#E63F00]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Create Voice
        </Link>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "all", label: `My Voices (${voices.length})` },
              { id: "favourites", label: `Favourites (${favouriteVoiceIds.length})` },
              { id: "recent", label: "Recently Used" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                tab === t.id
                  ? "bg-[#141414] text-[#FAF7F2]"
                  : "border border-[var(--border-light)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-[var(--border-light)] bg-[var(--bg-elevated)] px-3 py-2">
            <Search className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search voices…"
              aria-label="Search saved voices"
              className="w-40 bg-transparent text-xs focus:outline-none sm:w-52"
            />
          </div>

          <select
            aria-label="Sort voices"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortMode)}
            className="rounded-xl border border-[var(--border-light)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-medium"
          >
            <option value="newest">Newest</option>
            <option value="name">Name (A–Z)</option>
          </select>

          <div className="flex rounded-xl border border-[var(--border-light)] bg-[var(--bg-elevated)] p-0.5">
            <button
              type="button"
              onClick={() => setView("grid")}
              aria-label="Grid view"
              className={`rounded-lg p-1.5 ${view === "grid" ? "bg-[#141414] text-white" : "text-[var(--text-secondary)]"}`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setView("list")}
              aria-label="List view"
              className={`rounded-lg p-1.5 ${view === "list" ? "bg-[#141414] text-white" : "text-[var(--text-secondary)]"}`}
            >
              <List className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Voices Collection */}
      {voices.length === 0 ? (
        <EmptyState
          icon={Mic}
          title="No saved voices yet"
          description="Record your microphone or upload a short speech sample in Voice Lab and save it to build your library."
          actionLabel="Clone Your First Voice"
          actionHref="/studio/voice-lab"
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No matching voices"
          description="Try clearing your search query or switching library filters."
          actionLabel="Reset Filters"
          onAction={() => {
            setTab("all");
            setSearch("");
          }}
        />
      ) : (
        <div className={view === "grid" ? "grid gap-4 md:grid-cols-2 lg:grid-cols-3" : "space-y-3"}>
          {filtered.map((voice) => {
            const isFav = favouriteVoiceIds.includes(voice.id);
            const isPlaying = playingId === voice.id;
            const usageCount = jobs.filter((j) => j.ref_storage_path === voice.ref_storage_path).length;

            return (
              <article
                key={voice.id}
                className={`rounded-2xl border border-[var(--border-light)] bg-[var(--bg-elevated)] p-5 transition-colors hover:border-[#FF4800]/50 ${
                  view === "list" ? "flex flex-wrap items-center justify-between gap-4" : "flex flex-col justify-between"
                }`}
              >
                <div className="flex min-w-0 items-start gap-3.5">
                  <VoiceAbstractArt seed={voice.id} />
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => void openDrawer(voice)}
                      className="truncate text-left text-base font-semibold hover:text-[#FF4800]"
                    >
                      {voice.name}
                    </button>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {voice.ref_text || "Auto-transcribed reference profile"}
                    </p>
                    <div className="mt-2 font-mono text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                      {usageCount} {usageCount === 1 ? "render" : "renders"} &bull;{" "}
                      {new Date(voice.created_at).toLocaleDateString()}
                    </div>
                  </div>
                </div>

                <div className={`flex items-center justify-between gap-2 ${view === "grid" ? "mt-5 border-t border-[var(--border-light)] pt-3.5" : ""}`}>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleTogglePreview(voice)}
                      aria-label={isPlaying ? `Pause ${voice.name}` : `Preview ${voice.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-light)] bg-[var(--bg-primary)] hover:border-[#FF4800] hover:text-[#FF4800]"
                    >
                      {isPlaying ? <Pause className="h-3.5 w-3.5 fill-current" /> : <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />}
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleFavouriteVoice(voice.id)}
                      aria-label={isFav ? "Remove from favourites" : "Add to favourites"}
                      className={`rounded-lg p-1.5 transition-colors ${
                        isFav ? "text-[#FF4800]" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      <Heart className={`h-4 w-4 ${isFav ? "fill-current" : ""}`} />
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeleteTarget(voice)}
                      aria-label={`Delete ${voice.name}`}
                      className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:text-[#D64545]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void openDrawer(voice)}
                      className="rounded-lg border border-[var(--border-light)] px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--bg-secondary)]"
                    >
                      Details
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDraftVoiceId(voice.id);
                        router.push("/studio/tts");
                      }}
                      className="rounded-lg bg-[#141414] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#FF4800]"
                    >
                      Use Voice
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Contextual Voice Details Drawer */}
      {detailVoice && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Voice profile details"
          onClick={() => setDetailVoice(null)}
          className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-md flex-col justify-between overflow-y-auto border-l border-[var(--border-light)] bg-[var(--bg-elevated)] p-6 shadow-2xl"
          >
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-[var(--border-light)] pb-4">
                <div className="flex items-center gap-3">
                  <AudioWaveform className="h-5 w-5 text-[#FF4800]" />
                  <h2 className="text-lg font-bold">{detailVoice.name}</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailVoice(null)}
                  aria-label="Close drawer"
                  className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div>
                <div className="mb-2 font-mono text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                  Reference Sample
                </div>
                {detailPreviewUrl ? (
                  <WaveSurferPlayer src={detailPreviewUrl} title={detailVoice.name} theme="dark" height={48} />
                ) : (
                  <div className="rounded-xl border border-[var(--border-light)] bg-[var(--bg-primary)] p-4 text-xs text-[var(--text-secondary)]">
                    Loading reference sample…
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Voice Name
                  </label>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-light)] bg-[var(--bg-primary)] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Reference Transcript
                  </label>
                  <textarea
                    rows={3}
                    value={editTranscript}
                    onChange={(e) => setEditTranscript(e.target.value)}
                    placeholder="Auto-transcribed on generation if left blank…"
                    className="w-full rounded-xl border border-[var(--border-light)] bg-[var(--bg-primary)] p-3 text-xs"
                  />
                </div>
                <button
                  type="button"
                  disabled={savingEdit || !editName.trim()}
                  onClick={() => void handleSaveDetails()}
                  className="w-full rounded-xl bg-[#141414] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#FF4800] disabled:opacity-50"
                >
                  {savingEdit ? "Saving…" : "Save Changes"}
                </button>
              </div>

              <div className="rounded-xl border border-[var(--border-light)] bg-[var(--bg-primary)] p-4 text-xs">
                <div className="flex justify-between py-1">
                  <span className="text-[var(--text-secondary)]">Created</span>
                  <span className="font-mono">{new Date(detailVoice.created_at).toLocaleDateString()}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-[var(--text-secondary)]">Consent Verified</span>
                  <span className="font-mono text-[#27865A]">Yes</span>
                </div>
              </div>
            </div>

            <div className="mt-6 flex gap-3 border-t border-[var(--border-light)] pt-4">
              <button
                type="button"
                onClick={() => setDeleteTarget(detailVoice)}
                className="rounded-xl border border-[#D64545]/40 px-4 py-2.5 text-xs font-semibold text-[#D64545] hover:bg-[#D64545]/10"
              >
                Delete Voice
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraftVoiceId(detailVoice.id);
                  setDetailVoice(null);
                  router.push("/studio/tts");
                }}
                className="flex-1 rounded-xl bg-[#FF4800] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#E63F00]"
              >
                Use in Text to Speech
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        title={`Delete “${deleteTarget?.name}”?`}
        description="This permanently removes the saved voice profile and deletes its reference media from private Supabase Storage."
        confirmLabel="Delete Voice"
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          setDeleting(true);
          await deleteVoice(deleteTarget);
          setDeleting(false);
          if (detailVoice?.id === deleteTarget.id) setDetailVoice(null);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
