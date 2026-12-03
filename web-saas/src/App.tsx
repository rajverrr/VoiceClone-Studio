import type { Session } from "@supabase/supabase-js";
import {
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  FileAudio,
  Loader2,
  LogOut,
  Mic,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { LegalModal, type LegalDocKind } from "./components/LegalModal";
import { PricingModal } from "./components/PricingModal";
import { CREDIT_PACKS, estimateScriptSeconds, formatSeconds } from "./lib/packs";
import {
  isSupabaseConfigured,
  supabase,
  type CloneJobRow,
  type VoiceProfileRow,
} from "./lib/supabase";

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [creditsSeconds, setCreditsSeconds] = useState<number>(60);
  const [voices, setVoices] = useState<VoiceProfileRow[]>([]);
  const [jobs, setJobs] = useState<CloneJobRow[]>([]);
  const [signedAudioUrls, setSignedAudioUrls] = useState<Record<string, { wav?: string; mp3?: string }>>({});

  const [selectedVoiceId, setSelectedVoiceId] = useState<string>("");
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [saveVoiceName, setSaveVoiceName] = useState("");
  const [startSec, setStartSec] = useState("");
  const [endSec, setEndSec] = useState("");
  const [refText, setRefText] = useState("");
  const [language, setLanguage] = useState("English");
  const [script, setScript] = useState("");
  const [consentAttested, setConsentAttested] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [pricingOpen, setPricingOpen] = useState(false);
  const [legalDoc, setLegalDoc] = useState<LegalDocKind>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_ev, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  async function loadUserData() {
    if (!supabase || !session?.user) return;
    const [profRes, voicesRes, jobsRes] = await Promise.all([
      supabase.from("user_profiles").select("credits_seconds").eq("id", session.user.id).single(),
      supabase.from("voice_profiles").select("*").order("created_at", { ascending: false }),
      supabase.from("clone_jobs").select("*").order("created_at", { ascending: false }).limit(15),
    ]);
    if (profRes.data) setCreditsSeconds(profRes.data.credits_seconds);
    if (voicesRes.data) setVoices(voicesRes.data);
    if (jobsRes.data) {
      setJobs(jobsRes.data);
      for (const job of jobsRes.data) {
        if (job.status === "completed" && !signedAudioUrls[job.id]) {
          void resolveJobUrls(job);
        }
      }
    }
  }

  async function resolveJobUrls(job: CloneJobRow) {
    if (!supabase) return;
    const [wavRes, mp3Res] = await Promise.all([
      job.output_wav_path
        ? supabase.storage.from("voice-outputs").createSignedUrl(job.output_wav_path, 3600)
        : Promise.resolve({ data: null }),
      job.output_mp3_path
        ? supabase.storage.from("voice-outputs").createSignedUrl(job.output_mp3_path, 3600)
        : Promise.resolve({ data: null }),
    ]);
    setSignedAudioUrls((prev) => ({
      ...prev,
      [job.id]: {
        wav: wavRes.data?.signedUrl,
        mp3: mp3Res.data?.signedUrl,
      },
    }));
  }

  useEffect(() => {
    if (session?.user) void loadUserData();
  }, [session?.user?.id]);

  // Poll every 3.5s while any job is queued or processing
  useEffect(() => {
    const hasActive = jobs.some((j) => j.status === "queued" || j.status === "processing");
    if (!hasActive || !session?.user) return;
    const timer = setInterval(() => void loadUserData(), 3500);
    return () => clearInterval(timer);
  }, [jobs, session?.user?.id]);

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setAuthLoading(true);
    setAuthMsg(null);
    const fn =
      authMode === "signin"
        ? supabase.auth.signInWithPassword({ email: authEmail, password: authPassword })
        : supabase.auth.signUp({ email: authEmail, password: authPassword });
    const { error } = await fn;
    setAuthLoading(false);
    if (error) {
      setAuthMsg(error.message);
    } else if (authMode === "signup") {
      setAuthMsg("Account created! Check your email to confirm (or sign in if email confirm is off).");
    }
  }

  async function handleDeleteVoice(v: VoiceProfileRow) {
    if (!supabase) return;
    await supabase.from("voice_profiles").delete().eq("id", v.id);
    await supabase.storage.from("voice-uploads").remove([v.ref_storage_path]);
    if (selectedVoiceId === v.id) setSelectedVoiceId("");
    await loadUserData();
  }

  async function handleGenerate() {
    if (!supabase || !session?.user) return;
    setStatusError(null);

    if (!consentAttested) {
      setStatusError("Please confirm speaker consent / voice ownership before generating.");
      return;
    }
    if (!script.trim()) {
      setStatusError("Please enter the script you want voiced.");
      return;
    }
    if (!selectedVoiceId && !mediaFile) {
      setStatusError("Upload a reference voice/video clip or pick a saved voice profile.");
      return;
    }

    const estSec = estimateScriptSeconds(script);
    if (creditsSeconds < estSec) {
      setStatusError(`Need ~${formatSeconds(estSec)} credit, but you have ${formatSeconds(creditsSeconds)}.`);
      setPricingOpen(true);
      return;
    }

    setSubmitting(true);
    try {
      let refStoragePath = "";
      let activeRefText = refText.trim();

      if (selectedVoiceId) {
        const found = voices.find((v) => v.id === selectedVoiceId);
        if (!found) throw new Error("Selected voice profile not found.");
        refStoragePath = found.ref_storage_path;
        if (!activeRefText && found.ref_text) activeRefText = found.ref_text;
      } else if (mediaFile) {
        if (mediaFile.size > 100 * 1024 * 1024) {
          throw new Error("File exceeds 100 MB limit. Trim to a 10–30 second clip first.");
        }
        const safeName = mediaFile.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        refStoragePath = `${session.user.id}/${Date.now()}_${safeName}`;
        const { error: upErr } = await supabase.storage
          .from("voice-uploads")
          .upload(refStoragePath, mediaFile, { upsert: false });
        if (upErr) throw new Error(upErr.message);

        if (saveVoiceName.trim()) {
          await supabase.from("voice_profiles").insert({
            user_id: session.user.id,
            name: saveVoiceName.trim(),
            ref_storage_path: refStoragePath,
            ref_text: activeRefText,
            consent_attested: true,
          });
        }
      }

      const { data, error: fnErr } = await supabase.functions.invoke("start-clone-job", {
        body: {
          script: script.trim(),
          ref_storage_path: refStoragePath,
          ref_text: activeRefText || null,
          language,
          consent_attested: true,
          start_sec: startSec ? Number(startSec) : null,
          end_sec: endSec ? Number(endSec) : null,
        },
      });

      if (fnErr || !data?.job_id) {
        throw new Error(fnErr?.message || data?.error || "Failed starting voice generation.");
      }

      setMediaFile(null);
      setSaveVoiceName("");
      await loadUserData();
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  const wordCount = script.trim() ? script.trim().split(/\s+/).length : 0;
  const estSeconds = estimateScriptSeconds(script);

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top_right,_rgba(79,70,229,0.18),_transparent_50%)] bg-slate-950 text-slate-100">
      {/* Header */}
      <header className="border-b border-slate-800/80 bg-slate-950/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-400 text-slate-950">
              <Mic className="h-5 w-5" />
            </div>
            <div>
              <span className="font-bold tracking-tight text-white">VoiceClone Studio</span>
              <span className="ml-2 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-2 py-0.5 text-[11px] font-medium text-cyan-300">
                Accent-Exact AI
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {session ? (
              <>
                <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5 text-sm">
                  <Clock className="h-4 w-4 text-cyan-400" />
                  <span className="font-semibold text-white">{formatSeconds(creditsSeconds)}</span>
                  <span className="hidden text-slate-400 sm:inline">credits left</span>
                </div>
                <button
                  onClick={() => setPricingOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-indigo-500"
                >
                  <CreditCard className="h-4 w-4" />
                  Buy Minutes
                </button>
                <button
                  onClick={() => supabase?.auth.signOut()}
                  className="rounded-xl border border-slate-800 p-2 text-slate-400 hover:bg-slate-900 hover:text-white"
                  title="Sign out"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            ) : (
              <button
                onClick={() => setLegalDoc("pricing")}
                className="rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-1.5 text-sm font-medium text-slate-200 hover:bg-slate-800"
              >
                Pricing (from ₹249)
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-8">
        {!isSupabaseConfigured && (
          <div className="mb-6 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-200">
            <strong>Preview Mode:</strong> Add <code>VITE_SUPABASE_URL</code> and{" "}
            <code>VITE_SUPABASE_ANON_KEY</code> in <code>web-saas/.env</code> (see{" "}
            <code>DEPLOY_SAAS.md</code>) to connect Auth, Storage, Modal GPU, and Razorpay checkout.
          </div>
        )}

        {!session ? (
          <div className="grid items-center gap-10 py-6 lg:grid-cols-2">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-300">
                <Sparkles className="h-3.5 w-3.5" /> 60 Seconds Free on Signup &bull; Zero Monthly Fee
              </div>
              <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
                Turn any video into your exact voice &amp; accent.
              </h1>
              <p className="mt-4 text-base leading-relaxed text-slate-300">
                Upload a raw WhatsApp video, reel, or voice note. Our GPU pipeline automatically isolates your cleanest speech clip, transcribes it verbatim, and generates long scripts in your real voice and regional accent—powered by commercially cleared Qwen3-TTS.
              </p>
              <div className="mt-6 grid gap-3 sm:grid-cols-3">
                {CREDIT_PACKS.map((p) => (
                  <div key={p.id} className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
                    <div className="text-xs font-medium text-slate-400">{p.name}</div>
                    <div className="mt-1 text-xl font-bold text-white">₹{p.amountInr}</div>
                    <div className="text-xs text-cyan-300">{p.minutesLabel}</div>
                  </div>
                ))}
              </div>
            </div>

            <form
              onSubmit={handleAuthSubmit}
              className="rounded-2xl border border-slate-800 bg-slate-900/90 p-6 shadow-xl"
            >
              <h2 className="text-xl font-bold text-white">
                {authMode === "signin" ? "Sign in to Studio" : "Create Free Account (60s Free)"}
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Test your own voice with 60 free seconds before buying any pack.
              </p>

              <div className="mt-5 space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-400">Email</label>
                  <input
                    type="email"
                    required
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-400">Password</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                  />
                </div>

                {authMsg && (
                  <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-2.5 text-xs text-cyan-200">
                    {authMsg}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={authLoading || !isSupabaseConfigured}
                  className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  {authLoading
                    ? "Please wait..."
                    : authMode === "signin"
                      ? "Sign In"
                      : "Create Account & Claim 60s Free"}
                </button>
              </div>

              <div className="mt-4 text-center text-xs text-slate-400">
                {authMode === "signin" ? "New here? " : "Already have an account? "}
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode(authMode === "signin" ? "signup" : "signin");
                    setAuthMsg(null);
                  }}
                  className="font-semibold text-cyan-300 hover:underline"
                >
                  {authMode === "signin" ? "Create free account" : "Sign in"}
                </button>
              </div>
            </form>
          </div>
        ) : (
          <div className="space-y-8">
            <div className="grid gap-6 lg:grid-cols-2">
              {/* Left: Reference Video / Saved Profile */}
              <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6">
                <h2 className="text-base font-bold text-white">1. Reference Voice or Video</h2>

                {voices.length > 0 && (
                  <div className="mt-4">
                    <label className="mb-1.5 block text-xs text-slate-400">
                      Reuse a Saved Voice Profile (optional)
                    </label>
                    <div className="flex gap-2">
                      <select
                        value={selectedVoiceId}
                        onChange={(e) => setSelectedVoiceId(e.target.value)}
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                      >
                        <option value="">-- Upload a new audio or video clip --</option>
                        {voices.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.name}
                          </option>
                        ))}
                      </select>
                      {selectedVoiceId && (
                        <button
                          type="button"
                          onClick={() => {
                            const found = voices.find((v) => v.id === selectedVoiceId);
                            if (found) void handleDeleteVoice(found);
                          }}
                          className="rounded-xl border border-slate-700 px-3 text-red-400 hover:bg-red-500/10"
                          title="Delete saved voice"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {!selectedVoiceId && (
                  <div className="mt-4 space-y-3">
                    <div
                      onClick={() => fileInputRef.current?.click()}
                      className="cursor-pointer rounded-xl border border-dashed border-slate-700 bg-slate-950/70 p-6 text-center transition hover:border-cyan-400"
                    >
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="audio/*,video/*"
                        className="hidden"
                        onChange={(e) => setMediaFile(e.target.files?.[0] || null)}
                      />
                      <Upload className="mx-auto h-7 w-7 text-cyan-400" />
                      <div className="mt-2 text-sm font-semibold text-white">
                        {mediaFile
                          ? `${mediaFile.name} (${(mediaFile.size / 1048576).toFixed(1)} MB)`
                          : "Click to upload your Voice or Video clip"}
                      </div>
                      <div className="mt-1 text-xs text-slate-400">
                        MP4, MOV, WAV, MP3, M4A (max 100 MB &bull; 8–15s solo speech works best)
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-xs text-slate-400">Trim Start (sec, optional)</label>
                        <input
                          type="number"
                          min="0"
                          step="0.5"
                          value={startSec}
                          onChange={(e) => setStartSec(e.target.value)}
                          placeholder="Auto best 10s"
                          className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-slate-400">Trim End (sec, optional)</label>
                        <input
                          type="number"
                          min="0"
                          step="0.5"
                          value={endSec}
                          onChange={(e) => setEndSec(e.target.value)}
                          placeholder="Auto"
                          className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-xs text-slate-400">Save Profile As (optional)</label>
                        <input
                          type="text"
                          value={saveVoiceName}
                          onChange={(e) => setSaveVoiceName(e.target.value)}
                          placeholder="e.g. My Voice"
                          className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-slate-400">Language</label>
                        <select
                          value={language}
                          onChange={(e) => setLanguage(e.target.value)}
                          className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                        >
                          <option value="English">English</option>
                          <option value="Hindi">Hindi</option>
                          <option value="Auto">Auto-detect</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                <div className="mt-3">
                  <label className="mb-1 block text-xs text-slate-400">
                    Reference Transcript (optional — auto-transcribed via Whisper if blank)
                  </label>
                  <input
                    type="text"
                    value={refText}
                    onChange={(e) => setRefText(e.target.value)}
                    placeholder="Leave blank for automatic verbatim transcription"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                  />
                </div>

                <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs leading-relaxed text-slate-300">
                  <input
                    type="checkbox"
                    checked={consentAttested}
                    onChange={(e) => setConsentAttested(e.target.checked)}
                    className="mt-0.5 accent-indigo-500"
                  />
                  <span>
                    <ShieldCheck className="mr-1 inline h-4 w-4 text-emerald-400" />
                    I confirm this is my own voice or I have explicit permission from the speaker. I will not use this tool for impersonation or unauthorized cloning.
                  </span>
                </label>
              </div>

              {/* Right: Script & Generate */}
              <div className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/80 p-6">
                <div>
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold text-white">2. Narration Script</h2>
                    <span className="text-xs text-slate-400">
                      {wordCount} words &bull; ~{formatSeconds(estSeconds)} credit
                    </span>
                  </div>

                  <textarea
                    rows={11}
                    value={script}
                    onChange={(e) => setScript(e.target.value)}
                    placeholder="Paste your script here. Blank lines add natural scene pauses..."
                    className="mt-3 w-full rounded-xl border border-slate-700 bg-slate-950 p-3.5 text-sm leading-relaxed text-white outline-none focus:border-indigo-500"
                  />

                  {statusError && (
                    <div className="mt-3 rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
                      {statusError}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleGenerate}
                  className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 px-5 py-3 text-sm font-bold text-white shadow-lg transition hover:opacity-95 disabled:opacity-50"
                >
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
                  {submitting ? "Uploading & Starting GPU..." : "Generate Voiceover"}
                </button>
              </div>
            </div>

            {/* Jobs List */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6">
              <h2 className="text-base font-bold text-white">Recent Voiceovers</h2>
              {jobs.length === 0 ? (
                <p className="mt-3 text-sm text-slate-400">
                  No generations yet. Upload a clip and paste a script above to get started.
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {jobs.map((job) => {
                    const urls = signedAudioUrls[job.id];
                    return (
                      <div
                        key={job.id}
                        className="rounded-xl border border-slate-800 bg-slate-950/70 p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-sm font-medium text-white">
                            <FileAudio className="h-4 w-4 text-cyan-400" />
                            <span className="line-clamp-1 max-w-md">{job.script}</span>
                          </div>
                          <div className="flex items-center gap-2 text-xs">
                            {job.status === "completed" && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-emerald-300">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                {job.duration_sec}s ready
                              </span>
                            )}
                            {(job.status === "queued" || job.status === "processing") && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/20 px-2.5 py-0.5 text-indigo-300">
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                {job.status}
                              </span>
                            )}
                            {job.status === "failed" && (
                              <span className="rounded-full bg-red-500/15 px-2.5 py-0.5 text-red-300">
                                failed (refunded)
                              </span>
                            )}
                          </div>
                        </div>

                        {job.status === "failed" && job.error_message && (
                          <p className="mt-2 text-xs text-red-300">{job.error_message}</p>
                        )}

                        {job.status === "completed" && urls && (
                          <div className="mt-3 flex flex-wrap items-center gap-3">
                            {(urls.mp3 || urls.wav) && (
                              <audio controls src={urls.mp3 || urls.wav} className="h-9 flex-1 min-w-[220px]" />
                            )}
                            {urls.wav && (
                              <a
                                href={urls.wav}
                                download={`voiceclone_${job.id.slice(0, 8)}.wav`}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                              >
                                <Download className="h-3.5 w-3.5" /> WAV
                              </a>
                            )}
                            {urls.mp3 && (
                              <a
                                href={urls.mp3}
                                download={`voiceclone_${job.id.slice(0, 8)}.mp3`}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                              >
                                <Download className="h-3.5 w-3.5" /> MP3
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Footer (Razorpay compliance links) */}
      <footer className="mt-12 border-t border-slate-800/80 py-6 text-center text-xs text-slate-500">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-5 px-5">
          <span>&copy; {new Date().getFullYear()} VoiceClone Studio</span>
          {(["pricing", "privacy", "terms", "refunds", "contact"] as const).map((k) => (
            <button
              key={k}
              onClick={() => setLegalDoc(k)}
              className="capitalize text-slate-400 hover:text-white hover:underline"
            >
              {k === "refunds" ? "Refund Policy" : k}
            </button>
          ))}
        </div>
      </footer>

      <PricingModal
        open={pricingOpen}
        onClose={() => setPricingOpen(false)}
        userEmail={session?.user?.email || ""}
        onCreditsUpdated={(c) => setCreditsSeconds(c)}
      />
      <LegalModal doc={legalDoc} onClose={() => setLegalDoc(null)} />
    </div>
  );
}
