"use client";

import {
  ArrowRight,
  Clock,
  FolderKanban,
  LayoutGrid,
  List,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ConfirmationDialog } from "@/components/studio/ConfirmationDialog";
import { EmptyState } from "@/components/studio/EmptyState";
import { useStudio, type StudioProject } from "@/components/studio/StudioContext";
import { countWords, estimateScriptSeconds, formatSeconds } from "@/lib/packs";

export default function ProjectsPage() {
  const router = useRouter();
  const {
    projects,
    voices,
    jobs,
    createProject,
    updateProject,
    deleteProject,
    setActiveProjectId,
    setDraftTitle,
    setDraftScript,
    setDraftLanguage,
    setDraftVoiceId,
    showToast,
  } = useStudio();

  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<"recent" | "title">("recent");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [editingProject, setEditingProject] = useState<StudioProject | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StudioProject | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects
      .filter((p) => {
        if (!q) return true;
        return p.title.toLowerCase().includes(q) || p.script.toLowerCase().includes(q);
      })
      .sort((a, b) =>
        sort === "title"
          ? a.title.localeCompare(b.title)
          : new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
      );
  }, [projects, search, sort]);

  function openInTts(project: StudioProject) {
    setActiveProjectId(project.id);
    setDraftTitle(project.title);
    setDraftScript(project.script);
    setDraftLanguage(project.language);
    setDraftVoiceId(project.voiceId);
    router.push("/studio/tts");
  }

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-light)] pb-6">
        <div>
          <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--text-secondary)]">
            05 / PROJECTS
          </div>
          <h1 className="mt-2 text-4xl font-bold tracking-[-0.04em] sm:text-5xl">
            Everything you{" "}
            <span className="font-serif-editorial italic font-normal text-[#FF4800]">
              create.
            </span>
          </h1>
        </div>

        <button
          type="button"
          onClick={() => {
            const p = createProject(`Project ${projects.length + 1}`);
            setEditingProject(p);
            showToast("Created new project.");
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-[#FF4800] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#E63F00]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Create Project
        </button>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 rounded-xl border border-[var(--border-light)] bg-[var(--bg-elevated)] px-3 py-2">
          <Search className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects…"
            aria-label="Search projects"
            className="w-48 bg-transparent text-xs focus:outline-none sm:w-64"
          />
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Sort projects"
            value={sort}
            onChange={(e) => setSort(e.target.value as "recent" | "title")}
            className="rounded-xl border border-[var(--border-light)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-medium"
          >
            <option value="recent">Recently Edited</option>
            <option value="title">Title (A–Z)</option>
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

      {projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          description="Create a project to organize narration scripts, assign voices, and track rendered audio."
          actionLabel="Create First Project"
          onAction={() => {
            const p = createProject("Untitled Project");
            setEditingProject(p);
          }}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No matching projects"
          description="Try a different search term."
          actionLabel="Clear Search"
          onAction={() => setSearch("")}
        />
      ) : (
        <div className={view === "grid" ? "grid gap-4 md:grid-cols-2 lg:grid-cols-3" : "space-y-3"}>
          {filtered.map((project) => {
            const voiceName = voices.find((v) => v.id === project.voiceId)?.name || "Unassigned";
            const estSec = estimateScriptSeconds(project.script);
            const matchingJobs = jobs.filter(
              (j) => project.script.trim() && j.script.trim() === project.script.trim(),
            ).length;

            return (
              <article
                key={project.id}
                className={`rounded-2xl border border-[var(--border-light)] bg-[var(--bg-elevated)] p-5 transition-colors hover:border-[#FF4800]/50 ${
                  view === "list" ? "flex flex-wrap items-center justify-between gap-4" : "flex flex-col justify-between"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingProject(project)}
                      className="truncate text-left text-base font-semibold hover:text-[#FF4800]"
                    >
                      {project.title}
                    </button>
                    <span className="shrink-0 rounded-md bg-[var(--bg-secondary)] px-2 py-0.5 font-mono text-[10px] uppercase">
                      {project.language}
                    </span>
                  </div>

                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {project.script || "Empty script — click to start writing."}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-3 font-mono text-[10px] text-[var(--text-secondary)] tabular-nums">
                    <span>{voiceName}</span>
                    <span>&bull;</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3 text-[#FF4800]" /> ~{formatSeconds(estSec)}
                    </span>
                    <span>&bull;</span>
                    <span>{matchingJobs} tracks</span>
                  </div>
                </div>

                <div className={`flex items-center justify-between gap-2 ${view === "grid" ? "mt-5 border-t border-[var(--border-light)] pt-3.5" : ""}`}>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditingProject(project)}
                      className="rounded-lg border border-[var(--border-light)] px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--bg-secondary)]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(project)}
                      aria-label={`Delete ${project.title}`}
                      className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:text-[#D64545]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => openInTts(project)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#141414] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#FF4800]"
                  >
                    Open Studio <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Project Editor Drawer */}
      {editingProject && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit project"
          onClick={() => setEditingProject(null)}
          className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-lg flex-col justify-between overflow-y-auto border-l border-[var(--border-light)] bg-[var(--bg-elevated)] p-6 shadow-2xl"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-[var(--border-light)] pb-4">
                <h2 className="text-lg font-bold">Project Workspace</h2>
                <button
                  type="button"
                  onClick={() => setEditingProject(null)}
                  aria-label="Close drawer"
                  className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Project Title
                </label>
                <input
                  type="text"
                  value={editingProject.title}
                  onChange={(e) => {
                    const next = { ...editingProject, title: e.target.value };
                    setEditingProject(next);
                    updateProject(next.id, { title: next.title });
                  }}
                  className="w-full rounded-xl border border-[var(--border-light)] bg-[var(--bg-primary)] px-3.5 py-2 text-sm font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Voice
                  </label>
                  <select
                    value={editingProject.voiceId}
                    onChange={(e) => {
                      const next = { ...editingProject, voiceId: e.target.value };
                      setEditingProject(next);
                      updateProject(next.id, { voiceId: next.voiceId });
                    }}
                    className="w-full rounded-xl border border-[var(--border-light)] bg-[var(--bg-primary)] px-3 py-2 text-xs"
                  >
                    <option value="">Unassigned</option>
                    {voices.map((v) => (
                      <option key={v.id} value={v.id}>{v.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Language
                  </label>
                  <select
                    value={editingProject.language}
                    onChange={(e) => {
                      const next = { ...editingProject, language: e.target.value };
                      setEditingProject(next);
                      updateProject(next.id, { language: next.language });
                    }}
                    className="w-full rounded-xl border border-[var(--border-light)] bg-[var(--bg-primary)] px-3 py-2 text-xs"
                  >
                    <option value="English">English</option>
                    <option value="Hindi">Hindi</option>
                    <option value="Auto">Auto / Hinglish</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="mb-1 flex justify-between text-xs text-[var(--text-secondary)]">
                  <span>Script Content</span>
                  <span className="font-mono tabular-nums">{countWords(editingProject.script)} words</span>
                </div>
                <textarea
                  rows={10}
                  value={editingProject.script}
                  onChange={(e) => {
                    const next = { ...editingProject, script: e.target.value };
                    setEditingProject(next);
                    updateProject(next.id, { script: next.script });
                  }}
                  className="w-full rounded-xl border border-[var(--border-light)] bg-[var(--bg-primary)] p-3.5 text-sm leading-relaxed"
                />
              </div>
            </div>

            <div className="mt-6 flex gap-3 border-t border-[var(--border-light)] pt-4">
              <button
                type="button"
                onClick={() => setEditingProject(null)}
                className="rounded-xl border border-[var(--border-light)] px-4 py-2.5 text-xs font-semibold"
              >
                Done
              </button>
              <button
                type="button"
                onClick={() => {
                  openInTts(editingProject);
                  setEditingProject(null);
                }}
                className="flex-1 rounded-xl bg-[#FF4800] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#E63F00]"
              >
                Generate Speech in Text to Speech →
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        title={`Delete “${deleteTarget?.title}”?`}
        description="This removes the script project from your workspace. Already rendered audio remains in Generation History."
        confirmLabel="Delete Project"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteProject(deleteTarget.id);
            showToast("Project deleted.");
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
