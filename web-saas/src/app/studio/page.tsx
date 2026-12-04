"use client";

import {
  ArrowRight,
  ArrowUpRight,
  AudioWaveform,
  Clock,
  FolderKanban,
  Library,
  Mic,
  Play,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FlowingRibbon } from "@/components/studio/FlowingRibbon";
import { useStudio } from "@/components/studio/StudioContext";
import { formatSeconds } from "@/lib/packs";

export default function StudioOverviewPage() {
  const router = useRouter();
  const {
    session,
    creditsSeconds,
    voices,
    jobs,
    projects,
    signedAudioUrls,
    refSignedUrls,
    playTrack,
    createProject,
    setActiveProjectId,
    setDraftTitle,
    setDraftScript,
    setDraftLanguage,
    setDraftVoiceId,
  } = useStudio();

  const firstName =
    (session?.user?.user_metadata?.full_name as string | undefined)?.split(" ")[0] ||
    session?.user?.email?.split("@")[0] ||
    "Creator";

  const completedJobs = jobs.filter((j) => j.status === "completed");
  const totalGeneratedSec = completedJobs.reduce(
    (sum, j) => sum + Number(j.duration_sec || 0),
    0,
  );

  function handleQuickCreateProject() {
    const p = createProject("New Voice Project");
    setDraftTitle(p.title);
    setDraftScript(p.script);
    setDraftLanguage(p.language);
    setDraftVoiceId(p.voiceId);
    router.push("/studio/tts");
  }

  return (
    <div className="space-y-9">
      {/* Header with flowing decorative waveform */}
      <div className="relative overflow-hidden rounded-2xl border border-[var(--border-light)] bg-[var(--bg-elevated)] px-6 py-8 sm:px-9">
        <FlowingRibbon className="pointer-events-none absolute -right-12 -top-4 h-44 w-[480px] opacity-85" />
        <div className="relative z-10 max-w-xl">
          <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--text-secondary)]">
            01 / STUDIO OVERVIEW
          </div>
          <h1 className="mt-2 text-4xl font-bold tracking-[-0.04em] text-[var(--text-primary)] sm:text-5xl">
            Your creative{" "}
            <span className="font-serif-editorial italic font-normal text-[#FF4800]">
              studio.
            </span>
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
            Welcome back, {firstName}. Clone your voice from any sample, organize narration scripts, and export mastered 24&nbsp;kHz WAV &amp; MP3 tracks.
          </p>
        </div>
      </div>

      {/* Quick Actions — Editorial Composition */}
      <section aria-label="Quick actions">
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <Link
            href="/studio/voice-lab"
            className="group flex flex-col justify-between rounded-2xl border border-[#FF4800]/30 bg-[var(--bg-elevated)] p-5 transition-colors hover:border-[#FF4800]"
          >
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FF4800] text-white">
                <Mic className="h-4 w-4" aria-hidden="true" />
              </div>
              <ArrowUpRight className="h-4 w-4 text-[#FF4800] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </div>
            <div className="mt-6">
              <div className="text-base font-semibold text-[var(--text-primary)]">Clone a Voice</div>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">Record mic or upload clip</p>
            </div>
          </Link>

          <Link
            href="/studio/tts"
            className="group flex flex-col justify-between rounded-2xl border border-[var(--border-light)] bg-[var(--bg-elevated)] p-5 transition-colors hover:border-[#FF4800]/60"
          >
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--bg-secondary)] text-[#FF4800]">
                <AudioWaveform className="h-4 w-4" aria-hidden="true" />
              </div>
              <ArrowUpRight className="h-4 w-4 text-[var(--text-secondary)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#FF4800]" />
            </div>
            <div className="mt-6">
              <div className="text-base font-semibold">Generate Speech</div>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">Turn scripts into narration</p>
            </div>
          </Link>

          <Link
            href="/studio/voices"
            className="group flex flex-col justify-between rounded-2xl border border-[var(--border-light)] bg-[var(--bg-elevated)] p-5 transition-colors hover:border-[#FF4800]/60"
          >
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--bg-secondary)] text-[var(--text-primary)]">
                <Library className="h-4 w-4" aria-hidden="true" />
              </div>
              <ArrowUpRight className="h-4 w-4 text-[var(--text-secondary)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#FF4800]" />
            </div>
            <div className="mt-6">
              <div className="text-base font-semibold">Open Voice Library</div>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                {voices.length} saved {voices.length === 1 ? "voice" : "voices"}
              </p>
            </div>
          </Link>

          <button
            type="button"
            onClick={handleQuickCreateProject}
            className="group flex flex-col justify-between rounded-2xl border border-[var(--border-light)] bg-[var(--bg-elevated)] p-5 text-left transition-colors hover:border-[#FF4800]/60"
          >
            <div className="flex items-center justify-between w-full">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--bg-secondary)] text-[var(--text-primary)]">
                <FolderKanban className="h-4 w-4" aria-hidden="true" />
              </div>
              <ArrowUpRight className="h-4 w-4 text-[var(--text-secondary)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#FF4800]" />
            </div>
            <div className="mt-6">
              <div className="text-base font-semibold">Create a Project</div>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">Start a fresh script</p>
            </div>
          </button>
        </div>
      </section>

      {/* Studio Activity Metrics (100% real backend numbers) */}
      <section aria-label="Studio activity">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-[var(--border-light)] bg-[var(--bg-elevated)] p-5">
            <div className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
              Available Credits
            </div>
            <div className="mt-2 text-3xl font-bold tabular-nums">
              {formatSeconds(creditsSeconds)}
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border-light)] bg-[var(--bg-elevated)] p-5">
            <div className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
              Generated Audio
            </div>
            <div className="mt-2 text-3xl font-bold tabular-nums">
              {formatSeconds(totalGeneratedSec)}
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border-light)] bg-[var(--bg-elevated)] p-5">
            <div className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
              Saved Voices
            </div>
            <div className="mt-2 text-3xl font-bold tabular-nums">{voices.length}</div>
          </div>

          <div className="rounded-2xl border border-[var(--border-light)] bg-[var(--bg-elevated)] p-5">
            <div className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
              Total Renders
            </div>
            <div className="mt-2 text-3xl font-bold tabular-nums">{jobs.length}</div>
          </div>
        </div>
      </section>

      {/* Continue Creating & Recent Audio */}
      {jobs.length === 0 && voices.length === 0 ? (
        <section className="rounded-2xl border border-[var(--border-light)] bg-[var(--bg-elevated)] p-8 sm:p-10">
          <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div className="max-w-lg">
              <div className="inline-flex items-center gap-2 rounded-full bg-[#FF4800]/12 px-3 py-1 font-mono text-[11px] font-semibold text-[#FF4800]">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                FIRST-TIME STUDIO SETUP
              </div>
              <h2 className="mt-3 text-2xl font-bold tracking-tight">
                Record your first 10-second voice sample
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                You have <strong className="text-[var(--text-primary)]">{formatSeconds(creditsSeconds)}</strong> of free trial credits ready. Open Voice Lab to record with your microphone or drop a short video clip.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/studio/voice-lab"
                className="inline-flex items-center gap-2 rounded-xl bg-[#FF4800] px-5 py-3 text-xs font-semibold text-white hover:bg-[#E63F00]"
              >
                Clone First Voice <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/studio/tts"
                className="rounded-xl border border-[var(--border-light)] px-5 py-3 text-xs font-semibold hover:bg-[var(--bg-secondary)]"
              >
                Open Text to Speech
              </Link>
            </div>
          </div>
        </section>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Continue Creating (Projects) */}
          <section className="rounded-2xl border border-[var(--border-light)] bg-[var(--bg-elevated)] p-6 lg:col-span-6">
            <div className="flex items-center justify-between border-b border-[var(--border-light)] pb-4">
              <h2 className="text-lg font-semibold tracking-tight">Continue Creating</h2>
              <Link
                href="/studio/projects"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#FF4800] hover:underline"
              >
                All Projects <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="mt-4 space-y-2.5">
              {projects.slice(0, 4).map((p) => {
                const vName = voices.find((v) => v.id === p.voiceId)?.name || "Unassigned voice";
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-light)] bg-[var(--bg-primary)]/70 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold">{p.title}</div>
                      <div className="mt-0.5 flex items-center gap-2 font-mono text-[11px] text-[var(--text-secondary)]">
                        <span>{vName}</span>
                        <span>&bull;</span>
                        <span>{new Date(p.updatedAt).toLocaleDateString()}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveProjectId(p.id);
                        setDraftTitle(p.title);
                        setDraftScript(p.script);
                        setDraftLanguage(p.language);
                        setDraftVoiceId(p.voiceId);
                        router.push("/studio/tts");
                      }}
                      className="shrink-0 rounded-lg bg-[#141414] px-3 py-1.5 text-xs font-semibold text-[#FAF7F2] hover:bg-[#FF4800]"
                    >
                      Resume
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Recent Audio */}
          <section className="rounded-2xl border border-[var(--border-light)] bg-[var(--bg-elevated)] p-6 lg:col-span-6">
            <div className="flex items-center justify-between border-b border-[var(--border-light)] pb-4">
              <h2 className="text-lg font-semibold tracking-tight">Recent Audio</h2>
              <Link
                href="/studio/history"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#FF4800] hover:underline"
              >
                View All <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {completedJobs.length === 0 ? (
              <div className="py-10 text-center text-xs text-[var(--text-secondary)]">
                No completed voiceovers yet. Once a render finishes, play it right here.
              </div>
            ) : (
              <div className="mt-4 space-y-2.5">
                {completedJobs.slice(0, 4).map((job) => {
                  const urls = signedAudioUrls[job.id];
                  const playable = urls?.mp3 || urls?.wav;
                  return (
                    <div
                      key={job.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-light)] bg-[var(--bg-primary)]/70 px-4 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <button
                          type="button"
                          disabled={!playable}
                          onClick={() => {
                            if (!playable) return;
                            playTrack({
                              id: job.id,
                              title: job.script.slice(0, 42) + (job.script.length > 42 ? "…" : ""),
                              subtitle: `${job.language} · ${job.duration_sec}s`,
                              src: playable,
                              wavUrl: urls?.wav,
                              mp3Url: urls?.mp3,
                              refUrl: refSignedUrls[job.ref_storage_path],
                            });
                          }}
                          aria-label="Play audio"
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#141414] text-white transition-colors hover:bg-[#FF4800] disabled:opacity-40"
                        >
                          <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
                        </button>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium">{job.script}</div>
                          <div className="font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                            {job.language} &bull; {job.duration_sec}s
                          </div>
                        </div>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] text-[var(--text-secondary)]">
                        <Clock className="h-3 w-3 text-[#FF4800]" />
                        {job.duration_sec}s
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
