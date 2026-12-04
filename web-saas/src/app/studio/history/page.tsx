"use client";

import {
  CheckSquare,
  Download,
  History,
  Loader2,
  Play,
  RefreshCw,
  Search,
  Square,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { WaveSurferPlayer } from "@/components/WaveSurferPlayer";
import { ConfirmationDialog } from "@/components/studio/ConfirmationDialog";
import { EmptyState } from "@/components/studio/EmptyState";
import { useStudio } from "@/components/studio/StudioContext";
import { formatEngineLabel } from "@/lib/packs";
import type { CloneJobRow } from "@/lib/supabase";

type StatusFilter = "all" | "completed" | "active" | "failed";

function getDateBucket(iso: string): "Today" | "Yesterday" | "This Week" | "Earlier" {
  const d = new Date(iso);
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const ts = d.getTime();
  const dayMs = 86400000;
  if (ts >= startToday) return "Today";
  if (ts >= startToday - dayMs) return "Yesterday";
  if (ts >= startToday - 7 * dayMs) return "This Week";
  return "Earlier";
}

export default function HistoryPage() {
  const router = useRouter();
  const {
    jobs,
    signedAudioUrls,
    playTrack,
    deleteJob,
    bulkDeleteJobs,
    setDraftScript,
    setDraftLanguage,
  } = useStudio();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [langFilter, setLangFilter] = useState<string>("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CloneJobRow | null>(null);
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return jobs.filter((job) => {
      if (statusFilter === "completed" && job.status !== "completed") return false;
      if (statusFilter === "active" && job.status !== "queued" && job.status !== "processing") return false;
      if (statusFilter === "failed" && job.status !== "failed") return false;
      if (langFilter !== "all" && job.language !== langFilter) return false;
      if (q && !job.script.toLowerCase().includes(q) && !(job.ref_text || "").toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [jobs, search, statusFilter, langFilter]);

  const grouped = useMemo(() => {
    const order = ["Today", "Yesterday", "This Week", "Earlier"] as const;
    const map: Record<string, CloneJobRow[]> = {};
    for (const key of order) map[key] = [];
    for (const job of filtered) {
      map[getDateBucket(job.created_at)].push(job);
    }
    return order.filter((k) => map[k].length > 0).map((k) => ({ label: k, items: map[k] }));
  }, [filtered]);

  function toggleSelect(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  const deletableSelected = jobs.filter(
    (j) => selectedIds.includes(j.id) && (j.status === "completed" || j.status === "failed"),
  );

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-light)] pb-6">
        <div>
          <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--text-secondary)]">
            06 / GENERATION HISTORY
          </div>
          <h1 className="mt-2 text-4xl font-bold tracking-[-0.04em] sm:text-5xl">
            Your creative{" "}
            <span className="font-serif-editorial italic font-normal text-[#FF4800]">
              history.
            </span>
          </h1>
        </div>

        {deletableSelected.length > 0 && (
          <button
            type="button"
            onClick={() => setBulkConfirmOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#D64545] px-4 py-2 text-xs font-semibold text-white"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete Selected ({deletableSelected.length})
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(["all", "completed", "active", "failed"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold capitalize transition-colors ${
                statusFilter === st
                  ? "bg-[#141414] text-[#FAF7F2]"
                  : "border border-[var(--border-light)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {st}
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
              placeholder="Search scripts…"
              aria-label="Search history"
              className="w-40 bg-transparent text-xs focus:outline-none sm:w-52"
            />
          </div>

          <select
            aria-label="Filter by language"
            value={langFilter}
            onChange={(e) => setLangFilter(e.target.value)}
            className="rounded-xl border border-[var(--border-light)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-medium"
          >
            <option value="all">All Languages</option>
            <option value="English">English</option>
            <option value="Hindi">Hindi</option>
            <option value="Auto">Auto</option>
          </select>
        </div>
      </div>

      {/* Grouped Activity */}
      {jobs.length === 0 ? (
        <EmptyState
          icon={History}
          title="No generations yet"
          description="Your synthesized voiceovers, WAV/MP3 downloads, and failed-job credit refunds will appear here."
          actionLabel="Open Voice Lab"
          actionHref="/studio/voice-lab"
        />
      ) : grouped.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No matching generations"
          description="Adjust your filters or search keywords."
          actionLabel="Reset Filters"
          onAction={() => {
            setStatusFilter("all");
            setLangFilter("all");
            setSearch("");
          }}
        />
      ) : (
        <div className="space-y-8">
          {grouped.map((group) => (
            <section key={group.label} className="space-y-3">
              <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--text-secondary)]">
                {group.label}
              </h2>

              <div className="space-y-3">
                {group.items.map((job) => {
                  const urls = signedAudioUrls[job.id];
                  const playable = urls?.mp3 || urls?.wav;
                  const canDelete = job.status === "completed" || job.status === "failed";
                  const selected = selectedIds.includes(job.id);
                  const expanded = expandedId === job.id;

                  return (
                    <div
                      key={job.id}
                      className="rounded-2xl border border-[var(--border-light)] bg-[var(--bg-elevated)] p-4 sm:p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => toggleSelect(job.id)}
                              aria-label={selected ? "Deselect item" : "Select item"}
                              className="text-[var(--text-secondary)] hover:text-[#FF4800]"
                            >
                              {selected ? (
                                <CheckSquare className="h-4 w-4 text-[#FF4800]" />
                              ) : (
                                <Square className="h-4 w-4" />
                              )}
                            </button>
                          )}

                          {job.status === "completed" && playable ? (
                            <button
                              type="button"
                              onClick={() =>
                                playTrack({
                                  id: job.id,
                                  title: job.script.slice(0, 40),
                                  subtitle: `${job.language} · ${job.duration_sec}s`,
                                  src: playable,
                                  wavUrl: urls?.wav,
                                  mp3Url: urls?.mp3,
                                })
                              }
                              aria-label="Play in persistent player"
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#141414] text-white hover:bg-[#FF4800]"
                            >
                              <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
                            </button>
                          ) : (
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-secondary)]">
                              {(job.status === "queued" || job.status === "processing") ? (
                                <Loader2 className="h-4 w-4 animate-spin text-[#FF4800]" />
                              ) : (
                                <History className="h-4 w-4 text-[#D64545]" />
                              )}
                            </div>
                          )}

                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => setExpandedId(expanded ? null : job.id)}
                              className="truncate text-left text-sm font-semibold hover:text-[#FF4800]"
                            >
                              {job.script}
                            </button>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                              <span>{new Date(job.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                              <span>&bull;</span>
                              <span>{job.language}</span>
                              {job.engine && (
                                <>
                                  <span>&bull;</span>
                                  <span>{formatEngineLabel(job.engine)}</span>
                                </>
                              )}
                              <span>&bull;</span>
                              <span>
                                {job.status === "completed"
                                  ? `${job.duration_sec}s (${job.credits_charged}s billed)`
                                  : job.status === "failed"
                                    ? `Refunded ${job.credits_reserved}s`
                                    : job.status}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                              job.status === "completed"
                                ? "bg-[#27865A]/15 text-[#27865A]"
                                : job.status === "failed"
                                  ? "bg-[#D64545]/15 text-[#D64545]"
                                  : "bg-[#FF4800]/15 text-[#FF4800]"
                            }`}
                          >
                            {job.status}
                          </span>

                          {job.status === "failed" && (
                            <button
                              type="button"
                              onClick={() => {
                                setDraftScript(job.script);
                                setDraftLanguage(job.language);
                                router.push("/studio/voice-lab");
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-light)] px-2.5 py-1 text-xs font-medium hover:border-[#FF4800]"
                            >
                              <RefreshCw className="h-3 w-3" /> Retry
                            </button>
                          )}

                          {job.status === "completed" && urls?.wav && (
                            <a
                              href={urls.wav}
                              download={`voiceclone_studio_${job.id.slice(0, 8)}.wav`}
                              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-light)] px-2.5 py-1 font-mono text-[11px] hover:bg-[var(--bg-secondary)]"
                            >
                              <Download className="h-3 w-3" /> WAV
                            </a>
                          )}

                          {job.status === "completed" && urls?.mp3 && (
                            <a
                              href={urls.mp3}
                              download={`voiceclone_studio_${job.id.slice(0, 8)}.mp3`}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#FF4800] px-2.5 py-1 font-mono text-[11px] font-semibold text-white hover:bg-[#E63F00]"
                            >
                              <Download className="h-3 w-3" /> MP3
                            </a>
                          )}

                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(job)}
                              aria-label="Delete generation"
                              className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:text-[#D64545]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      {job.status === "failed" && job.error_message && (
                        <div className="mt-3 rounded-xl border border-[#D64545]/30 bg-[#D64545]/10 px-3.5 py-2 text-xs text-[#D64545]">
                          {job.error_message}
                        </div>
                      )}

                      {expanded && job.status === "completed" && playable && (
                        <div className="mt-4 border-t border-[var(--border-light)] pt-4">
                          <WaveSurferPlayer src={playable} title="History item" theme="dark" height={50} />
                          {job.ref_text && (
                            <p className="mt-2 font-mono text-[11px] text-[var(--text-secondary)]">
                              Transcribed reference: “{job.ref_text}”
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        title="Delete generation?"
        description="This permanently deletes the generation record and its WAV/MP3 files from Supabase Storage."
        confirmLabel="Delete"
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          setDeleting(true);
          await deleteJob(deleteTarget);
          setDeleting(false);
          setDeleteTarget(null);
        }}
      />

      <ConfirmationDialog
        open={bulkConfirmOpen}
        title={`Delete ${deletableSelected.length} selected items?`}
        description="This permanently deletes all selected completed/failed generations and their audio files."
        confirmLabel={`Delete ${deletableSelected.length}`}
        busy={deleting}
        onCancel={() => setBulkConfirmOpen(false)}
        onConfirm={async () => {
          setDeleting(true);
          await bulkDeleteJobs(deletableSelected);
          setSelectedIds([]);
          setDeleting(false);
          setBulkConfirmOpen(false);
        }}
      />
    </div>
  );
}
