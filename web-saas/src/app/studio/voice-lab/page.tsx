"use client";

import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Loader2,
  Mic,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Upload,
  Wand2,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { ReferenceTrimPreview } from "@/components/ReferenceTrimPreview";
import { VoiceRecorder } from "@/components/VoiceRecorder";
import { WaveSurferPlayer } from "@/components/WaveSurferPlayer";
import { FlowingRibbon } from "@/components/studio/FlowingRibbon";
import { useStudio } from "@/components/studio/StudioContext";
import {
  SCRIPT_PRESETS,
  VOICE_ENGINES,
  countWords,
  estimateScriptChunks,
  estimateScriptSeconds,
  formatSeconds,
  resolveEffectiveEngine,
} from "@/lib/packs";

type SourceMode = "upload" | "record" | "saved";

export default function VoiceLabPage() {
  const {
    voices,
    jobs,
    creditsSeconds,
    unlimitedGeneration,
    signedAudioUrls,
    refSignedUrls,
    draftScript,
    setDraftScript,
    draftLanguage,
    setDraftLanguage,
    draftEngine,
    setDraftEngine,
    draftExaggeration,
    setDraftExaggeration,
    draftCfgWeight,
    setDraftCfgWeight,
    draftVoiceId,
    setDraftVoiceId,
    startGeneration,
    createProject,
    showToast,
    setPricingOpen,
    playTrack,
  } = useStudio();

  const [sourceMode, setSourceMode] = useState<SourceMode>("upload");
  const [dragActive, setDragActive] = useState(false);
  const [mediaFiles, setMediaFiles] = useState<File[]>([]);
  const mediaFile = mediaFiles.length === 1 ? mediaFiles[0] : null;
  const [saveVoiceName, setSaveVoiceName] = useState("");
  const [startSec, setStartSec] = useState("");
  const [endSec, setEndSec] = useState("");
  const [refText, setRefText] = useState("");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [consentAttested, setConsentAttested] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const words = countWords(draftScript);
  const estSeconds = estimateScriptSeconds(draftScript);
  const estChunks = estimateScriptChunks(draftScript);
  const enoughCredits = unlimitedGeneration || estSeconds === 0 || creditsSeconds >= estSeconds;
  const hasSource = sourceMode === "saved" ? Boolean(draftVoiceId) : mediaFiles.length > 0;
  const canGenerate = hasSource && words > 0 && consentAttested && !submitting;

  const selectedVoice = sourceMode === "saved" ? voices.find((voice) => voice.id === draftVoiceId) : undefined;
  const multipleReferences = mediaFiles.length > 1 || Boolean(selectedVoice?.additional_ref_paths?.length);
  const effectiveEngine = draftEngine === "auto" && multipleReferences
    ? "qwen3_tts"
    : resolveEffectiveEngine(draftEngine, draftLanguage);
  const selectedEngineMeta = VOICE_ENGINES.find((e) => e.id === draftEngine) || VOICE_ENGINES[0];

  const currentJob = activeJobId
    ? jobs.find((j) => j.id === activeJobId) || null
    : jobs[0] || null;
  const currentUrls = currentJob ? signedAudioUrls[currentJob.id] : undefined;
  const currentRefUrl = currentJob ? refSignedUrls[currentJob.ref_storage_path] : undefined;

  const handleGenerate = useCallback(async () => {
    setErrorMsg(null);
    if (!unlimitedGeneration && estSeconds > creditsSeconds) {
      setErrorMsg(
        `This script needs ~${formatSeconds(estSeconds)} credit, while you have ${formatSeconds(creditsSeconds)}.`,
      );
      setPricingOpen(true);
      return;
    }

    setSubmitting(true);
    try {
      const id = await startGeneration({
        script: draftScript,
        language: draftLanguage,
        engine: draftEngine,
        exaggeration: effectiveEngine === "chatterbox" ? draftExaggeration : undefined,
        cfgWeight: effectiveEngine === "chatterbox" ? draftCfgWeight : undefined,
        voiceId: sourceMode === "saved" ? draftVoiceId : undefined,
        mediaFiles: sourceMode !== "saved" ? mediaFiles : undefined,
        saveVoiceName: sourceMode !== "saved" ? saveVoiceName : undefined,
        refText: multipleReferences ? undefined : refText,
        startSec: sourceMode !== "saved" ? startSec : undefined,
        endSec: sourceMode !== "saved" ? endSec : undefined,
        consentAttested,
      });
      if (id) {
        setActiveJobId(id);
        if (sourceMode !== "saved") {
          setMediaFiles([]);
          setSaveVoiceName("");
          setRefText("");
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed starting generation.");
    } finally {
      setSubmitting(false);
    }
  }, [
    estSeconds,
    creditsSeconds,
    unlimitedGeneration,
    setPricingOpen,
    startGeneration,
    draftScript,
    draftLanguage,
    draftEngine,
    effectiveEngine,
    draftExaggeration,
    draftCfgWeight,
    sourceMode,
    draftVoiceId,
    mediaFiles,
    saveVoiceName,
    refText,
    multipleReferences,
    startSec,
    endSec,
    consentAttested,
  ]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && canGenerate) {
        e.preventDefault();
        void handleGenerate();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canGenerate, handleGenerate]);

  function setReferenceFiles(files: File[]) {
    if (files.length > 4 || files.reduce((total, file) => total + file.size, 0) > 100 * 1024 * 1024) {
      setErrorMsg("Select up to four reference files totaling 100 MB or less.");
      return;
    }
    setErrorMsg(null);
    setMediaFiles(files);
    setDraftVoiceId("");
    setStartSec("");
    setEndSec("");
    setRefText("");
  }

  return (
    <div className="space-y-7">
      {/* Editorial Header */}
      <div className="relative overflow-hidden pb-1">
        <FlowingRibbon className="pointer-events-none absolute -right-10 -top-6 h-40 w-[440px] opacity-75" />
        <div className="relative z-10 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-4xl font-semibold tracking-[-0.04em] text-[var(--text-primary)] sm:text-5xl">
              Clone &amp;{" "}
              <span className="font-serif-editorial italic font-normal text-[#FF4800]">
                Synthesize.
              </span>
            </h1>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">
              Choose or record an authorized sample, write your narration, and render 24&nbsp;kHz speech.
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-[var(--border-light)] bg-[var(--bg-elevated)] px-4 py-2 text-xs">
            <span className={hasSource ? "font-semibold text-[#FF4800]" : "text-[var(--text-secondary)]"}>
              1. Voice
            </span>
            <span className="text-[var(--text-secondary)]">→</span>
            <span className={words > 0 ? "font-semibold text-[#FF4800]" : "text-[var(--text-secondary)]"}>
              2. Script
            </span>
            <span className="text-[var(--text-secondary)]">→</span>
            <span className={consentAttested ? "font-semibold text-[#27865A]" : "text-[var(--text-secondary)]"}>
              3. Generate
            </span>
          </div>
        </div>
      </div>

      {/* Balanced 2-Column Pure White / Ivory Workspace */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Panel — Voice Source */}
        <section
          aria-label="Voice source"
          className="flex flex-col justify-between rounded-2xl border border-[var(--border-light)] bg-[var(--bg-elevated)] p-6 lg:col-span-6"
        >
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold">1. Choose or record a voice</h2>
              <div className="flex rounded-xl border border-[var(--border-light)] bg-[var(--bg-primary)] p-1 text-xs font-medium">
                {(
                  [
                    { id: "upload", label: "Upload", icon: Upload },
                    { id: "record", label: "Record", icon: Mic },
                    { id: "saved", label: `Saved (${voices.length})`, icon: Sparkles },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = sourceMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        if (sourceMode === tab.id) return;
                        setReferenceFiles([]);
                        setSourceMode(tab.id);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-colors ${
                        active
                          ? "bg-[#141414] text-white"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      <Icon className={`h-3.5 w-3.5 ${active ? "text-[#FF4800]" : ""}`} aria-hidden="true" />
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {sourceMode === "upload" && (
              <div className="space-y-4">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => fileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    if (e.dataTransfer.files.length) setReferenceFiles(Array.from(e.dataTransfer.files));
                  }}
                  className={`cursor-pointer rounded-2xl border border-dashed p-8 text-center transition-colors ${
                    dragActive
                      ? "border-[#FF4800] bg-[#FF4800]/5"
                      : "border-[var(--border-light)] bg-[var(--bg-primary)] hover:border-[#FF4800]/70"
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="audio/*,video/*"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.length) setReferenceFiles(Array.from(e.target.files));
                      e.target.value = "";
                    }}
                  />
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[var(--bg-elevated)] text-[#FF4800] shadow-xs ring-1 ring-[var(--border-light)]">
                    <Upload className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="mt-3 truncate text-sm font-semibold">
                    {mediaFile
                      ? `${mediaFile.name} (${(mediaFile.size / 1048576).toFixed(1)} MB)`
                      : mediaFiles.length > 1 ? `${mediaFiles.length} reference files selected` : "Drop audio or video clips here"}
                  </div>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    Up to 4 audio or video files of the same speaker · 100 MB total
                  </p>
                </div>

                {mediaFiles.length > 1 && (
                  <ul aria-label="Selected reference files" className="space-y-2 text-xs">
                    {mediaFiles.map((file, index) => (
                      <li key={`${index}-${file.name}`} className="flex justify-between gap-3">
                        <span className="truncate">{file.name}</span>
                        <button
                          type="button"
                          aria-label={`Remove ${file.name}`}
                          className="font-medium text-[#FF4800] hover:underline"
                          onClick={() => setReferenceFiles(mediaFiles.filter((_, item) => item !== index))}
                        >
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {mediaFile && (
                  <div className="space-y-2">
                    <ReferenceTrimPreview
                      file={mediaFile}
                      startSec={startSec}
                      endSec={endSec}
                      onStartChange={(value) => {
                        setStartSec(value);
                        setRefText("");
                      }}
                      onEndChange={(value) => {
                        setEndSec(value);
                        setRefText("");
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setReferenceFiles([])}
                      className="text-xs font-medium text-[#FF4800] hover:underline"
                    >
                      Replace or remove file
                    </button>
                  </div>
                )}
              </div>
            )}

            {sourceMode === "record" && (
              <VoiceRecorder onClipReady={(file) => setReferenceFiles([file])} />
            )}

            {sourceMode === "saved" && (
              <div className="space-y-2">
                {voices.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[var(--border-light)] bg-[var(--bg-primary)] p-8 text-center text-xs text-[var(--text-secondary)]">
                    No saved voice profiles yet. Upload or record a clip and add a name under Optional Settings to save it.
                  </div>
                ) : (
                  <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                    {voices.map((v) => {
                      const selected = draftVoiceId === v.id;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => {
                            setDraftVoiceId(v.id);
                            setRefText(v.ref_text || "");
                          }}
                          className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left transition-colors ${
                            selected
                              ? "border-[#FF4800] bg-[#FF4800]/8"
                              : "border-[var(--border-light)] bg-[var(--bg-primary)] hover:border-[var(--text-secondary)]"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="truncate text-sm font-semibold">{v.name}</div>
                            <div className="truncate text-xs text-[var(--text-secondary)]">
                              {v.ref_text || "Auto-transcribed reference"}
                            </div>
                          </div>
                          {selected && <Check className="h-4 w-4 shrink-0 text-[#FF4800]" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Essential Language Choice */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-light)] pt-4">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Output language
              </span>
              <div className="flex rounded-xl border border-[var(--border-light)] bg-[var(--bg-primary)] p-1 text-xs font-medium">
                {(["English", "Hindi", "Auto"] as const).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setDraftLanguage(lang)}
                    className={`rounded-lg px-3 py-1.5 transition-colors ${
                      draftLanguage === lang
                        ? "bg-[#141414] text-white"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {lang}
                  </button>
                ))}
              </div>
            </div>

            {/* Dual-Engine Selector (Chatterbox + Qwen3-TTS) */}
            <div className="space-y-2 border-t border-[var(--border-light)] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Voice &amp; accent engine
                </span>
                <span className="rounded-full bg-[#FF4800]/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#FF4800]">
                  {effectiveEngine === "chatterbox"
                    ? "Chatterbox · Voice Clone"
                    : "Qwen3-TTS · Style & Accent"}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--border-light)] bg-[var(--bg-primary)] p-1 text-xs font-medium">
                {VOICE_ENGINES.map((eng) => {
                  const active = draftEngine === eng.id;
                  return (
                    <button
                      key={eng.id}
                      type="button"
                      onClick={() => setDraftEngine(eng.id)}
                      className={`rounded-lg px-2 py-1.5 text-center transition-colors ${
                        active
                          ? "bg-[#141414] text-white"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {eng.shortLabel}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                {selectedEngineMeta.description}
              </p>
            </div>

            {/* Expandable Optional Settings */}
            <div>
              <button
                type="button"
                onClick={() => setAdvancedOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                {advancedOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                Optional voice naming &amp; manual transcript
              </button>

              {advancedOpen && (
                <div className="mt-3 grid gap-3 rounded-xl border border-[var(--border-light)] bg-[var(--bg-primary)] p-4 sm:grid-cols-2">
                  {sourceMode !== "saved" && (
                    <div>
                      <label htmlFor="vl-voice-name" className="mb-1 block text-xs text-[var(--text-secondary)]">
                        Save Voice Profile As
                      </label>
                      <input
                        id="vl-voice-name"
                        type="text"
                        value={saveVoiceName}
                        onChange={(e) => setSaveVoiceName(e.target.value)}
                        placeholder="e.g. Studio Narrator…"
                        className="w-full rounded-xl border border-[var(--border-light)] bg-[var(--bg-elevated)] px-3 py-2 text-xs"
                      />
                    </div>
                  )}
                  {!multipleReferences && <div className={sourceMode === "saved" ? "sm:col-span-2" : ""}>
                    <label htmlFor="vl-ref-text" className="mb-1 block text-xs text-[var(--text-secondary)]">
                      Manual Reference Transcript (optional)
                    </label>
                    <input
                      id="vl-ref-text"
                      type="text"
                      value={refText}
                      onChange={(e) => setRefText(e.target.value)}
                      placeholder={
                        effectiveEngine === "chatterbox"
                          ? "Optional for Chatterbox (or used by Qwen3-TTS)…"
                          : "Whisper auto-transcribes if left blank…"
                      }
                      className="w-full rounded-xl border border-[var(--border-light)] bg-[var(--bg-elevated)] px-3 py-2 text-xs"
                    />
                  </div>}
                  {effectiveEngine === "chatterbox" && (
                    <>
                      <div>
                        <div className="mb-1 flex items-center justify-between text-xs text-[var(--text-secondary)]">
                          <span>Expressiveness</span>
                          <span className="font-mono text-[11px] text-[var(--text-primary)] tabular-nums">
                            {draftExaggeration.toFixed(2)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min="0.15"
                          max="0.95"
                          step="0.05"
                          value={draftExaggeration}
                          onChange={(e) => setDraftExaggeration(Number(e.target.value))}
                          aria-label="Chatterbox expressiveness"
                          className="studio-slider w-full"
                        />
                      </div>
                      <div>
                        <div className="mb-1 flex items-center justify-between text-xs text-[var(--text-secondary)]">
                          <span>Pacing &amp; Clarity</span>
                          <span className="font-mono text-[11px] text-[var(--text-primary)] tabular-nums">
                            {draftCfgWeight.toFixed(2)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min="0.20"
                          max="0.85"
                          step="0.05"
                          value={draftCfgWeight}
                          onChange={(e) => setDraftCfgWeight(Number(e.target.value))}
                          aria-label="Chatterbox pacing and clarity"
                          className="studio-slider w-full"
                        />
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Consent Verification */}
          <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--border-light)] bg-[var(--bg-primary)] p-3.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={consentAttested}
              onChange={(e) => setConsentAttested(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#FF4800]"
            />
            <span>
              <strong className="font-semibold text-[var(--text-primary)]">
                <ShieldCheck className="mr-1 inline h-3.5 w-3.5 text-[#FF4800]" aria-hidden="true" />
                Voice Ownership &amp; Consent:
              </strong>{" "}
              I confirm this is my own voice or I hold explicit permission from the speaker.
            </span>
          </label>
        </section>

        {/* Right Panel — Distraction-Free Script Editor */}
        <section
          aria-label="Narration script"
          className="flex flex-col justify-between rounded-2xl border border-[var(--border-light)] bg-[var(--bg-elevated)] p-6 lg:col-span-6"
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold">2. Write your script</h2>
              <span
                className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] tabular-nums ${
                  enoughCredits
                    ? "bg-[#27865A]/12 text-[#27865A]"
                    : "bg-[#D64545]/12 text-[#D64545]"
                }`}
              >
                {unlimitedGeneration ? "Unlimited generation" : estSeconds === 0
                  ? "Ready"
                  : enoughCredits
                    ? `~${formatSeconds(estSeconds)} est.`
                    : `Needs ~${formatSeconds(estSeconds)}`}
              </span>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {SCRIPT_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setDraftScript(p.text);
                    setDraftLanguage(p.language);
                  }}
                  className="rounded-lg border border-[var(--border-light)] bg-[var(--bg-primary)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:border-[#FF4800] hover:text-[var(--text-primary)]"
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="mt-3 overflow-hidden rounded-xl border border-[var(--border-light)] bg-[var(--bg-primary)]">
              <div className="flex items-center justify-between border-b border-[var(--border-light)] px-3.5 py-2 text-xs text-[var(--text-secondary)]">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDraftScript(`${draftScript.trimEnd()}\n\n`)}
                    className="rounded-md border border-[var(--border-light)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:border-[#FF4800]"
                  >
                    + Scene Pause
                  </button>
                  {draftScript && (
                    <button
                      type="button"
                      onClick={() => setDraftScript("")}
                      className="inline-flex items-center gap-1 px-1.5 py-1 text-[11px] hover:text-[var(--text-primary)]"
                    >
                      <RotateCcw className="h-3 w-3" /> Clear
                    </button>
                  )}
                </div>
                <span className="font-mono text-[11px] tabular-nums">
                  {words}w · {estChunks} chunks · {draftScript.length}/15,000
                </span>
              </div>

              <textarea
                rows={11}
                maxLength={15000}
                value={draftScript}
                onChange={(e) => setDraftScript(e.target.value)}
                placeholder="Paste narration or a timed brief. Use [pause 2s] for silence, [hold until resume] and [continue here] to skip a section, or [stop here] to end."
                aria-label="Narration script editor"
                className="w-full resize-none bg-transparent p-4 text-[15px] leading-[1.65] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none"
              />
            </div>

            {errorMsg && (
              <div role="alert" className="mt-4 flex items-start gap-2 rounded-xl border border-[#D64545] bg-[#D64545]/10 px-3.5 py-2.5 text-xs text-[#D64545]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}
          </div>

          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              disabled={!canGenerate}
              onClick={() => void handleGenerate()}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#FF4800] px-5 py-3 text-xs font-semibold text-white transition-colors hover:bg-[#E63F00] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Wand2 className="h-4 w-4" aria-hidden="true" />
              )}
              {submitting
                ? "Uploading & Dispatching…"
                : estSeconds > 0
                  ? `Generate Voiceover (~${formatSeconds(estSeconds)})`
                  : "Generate Voiceover"}
            </button>
          </div>
        </section>
      </div>

      {/* Output Monitor */}
      {currentJob && (
        <section
          aria-label="Output monitor"
          className="rounded-2xl border border-[var(--border-light)] bg-[var(--bg-elevated)] p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-light)] pb-4">
            <div className="flex items-center gap-2.5">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  currentJob.status === "completed"
                    ? "bg-[#27865A]"
                    : currentJob.status === "failed"
                      ? "bg-[#D64545]"
                      : "animate-pulse bg-[#FF4800]"
                }`}
              />
              <h2 className="text-sm font-semibold">
                Output Monitor —{" "}
                {currentJob.status === "completed"
                  ? `${currentJob.duration_sec}s Ready`
                  : currentJob.status}
              </h2>
            </div>

            {currentJob.status === "completed" && currentUrls && (
              <div className="flex flex-wrap items-center gap-2">
                {currentUrls.wav && (
                  <a
                    href={currentUrls.wav}
                    download={`voiceclone_studio_${currentJob.id.slice(0, 8)}.wav`}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-light)] px-3 py-1.5 text-xs font-semibold hover:bg-[var(--bg-secondary)]"
                  >
                    <Download className="h-3.5 w-3.5" /> WAV
                  </a>
                )}
                {currentUrls.mp3 && (
                  <a
                    href={currentUrls.mp3}
                    download={`voiceclone_studio_${currentJob.id.slice(0, 8)}.mp3`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF4800] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#E63F00]"
                  >
                    <Download className="h-3.5 w-3.5" /> MP3
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => {
                    createProject(`Voiceover ${currentJob.id.slice(0, 5)}`, {
                      script: currentJob.script,
                      language: currentJob.language,
                    });
                    showToast("Saved script to Projects.");
                  }}
                  className="rounded-xl border border-[var(--border-light)] px-3 py-1.5 text-xs font-semibold hover:bg-[var(--bg-secondary)]"
                >
                  Save to Project
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDraftScript(currentJob.script);
                    setDraftLanguage(currentJob.language);
                    showToast("Loaded script for regeneration.");
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-light)] px-3 py-1.5 text-xs font-semibold hover:bg-[var(--bg-secondary)]"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Regenerate
                </button>
              </div>
            )}
          </div>

          {currentJob.status === "failed" && currentJob.error_message && (
            <div className="mt-4 rounded-xl border border-[#D64545] bg-[#D64545]/10 p-4 text-xs text-[#D64545]">
              {currentJob.error_message} (Credits automatically refunded.)
            </div>
          )}

          {(currentJob.status === "queued" || currentJob.status === "processing") && (
            <div className="mt-4 flex items-center gap-3 rounded-xl bg-[#141414] px-4 py-5 text-xs text-white">
              <Loader2 className="h-4 w-4 animate-spin text-[#FF4800]" />
              <span>Synthesizing 24&nbsp;kHz audio chunks on GPU… Live status updates via Realtime.</span>
            </div>
          )}

          {currentJob.status === "completed" && (currentUrls?.mp3 || currentUrls?.wav) && (
            <div className="mt-4 space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                  Generated Audio
                </span>
                <button
                  type="button"
                  onClick={() =>
                    playTrack({
                      id: currentJob.id,
                      title: currentJob.script.slice(0, 40),
                      subtitle: `${currentJob.language} · ${currentJob.duration_sec}s`,
                      src: (currentUrls.mp3 || currentUrls.wav)!,
                      wavUrl: currentUrls.wav,
                      mp3Url: currentUrls.mp3,
                      refUrl: currentRefUrl,
                    })
                  }
                  className="text-xs font-semibold text-[#FF4800] hover:underline"
                >
                  Pin to Bottom Player
                </button>
              </div>

              <WaveSurferPlayer
                src={(currentUrls.mp3 || currentUrls.wav)!}
                title="Cloned voice output"
                theme="dark"
                height={56}
              />

              {currentRefUrl && (
                <div>
                  <div className="mb-2 font-mono text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                    Original Reference Comparison
                  </div>
                  <WaveSurferPlayer
                    src={currentRefUrl}
                    title="Original reference audio"
                    theme="light"
                    height={44}
                  />
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
