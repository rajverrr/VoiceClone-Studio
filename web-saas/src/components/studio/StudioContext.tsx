"use client";

import type { Session } from "@supabase/supabase-js";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { SCRIPT_PRESETS, type VoiceEngineId } from "../../lib/packs";
import {
  extractFunctionError,
  supabase,
  type CloneJobRow,
  type PaymentOrderRow,
  type UserProfileRow,
  type VoiceProfileRow,
} from "../../lib/supabase";
import type { LegalDocKind } from "../LegalModal";

export type ThemeMode = "light" | "dark" | "system";

export interface StudioProject {
  id: string;
  title: string;
  script: string;
  language: string;
  engine?: VoiceEngineId;
  voiceId: string;
  updatedAt: string;
}

export interface AudioPrefs {
  defaultLanguage: "English" | "Hindi" | "Auto";
  defaultEngine: VoiceEngineId;
  defaultExaggeration: number;
  defaultCfgWeight: number;
  defaultVoiceId: string;
  defaultSpeed: number;
  defaultFormat: "mp3" | "wav";
  autoplay: boolean;
}

export interface NotifPrefs {
  completedGenerations: boolean;
  failedGenerations: boolean;
  accountActivity: boolean;
  billingReminders: boolean;
  productUpdates: boolean;
}

export interface PersistentTrack {
  id: string;
  title: string;
  subtitle: string;
  src: string;
  wavUrl?: string;
  mp3Url?: string;
  refUrl?: string;
}

export interface StudioNotification {
  id: string;
  title: string;
  detail: string;
  time: string;
  kind: "success" | "error" | "info";
  read: boolean;
}

interface StudioContextValue {
  session: Session | null;
  authChecked: boolean;
  profile: UserProfileRow | null;
  creditsSeconds: number;
  unlimitedGeneration: boolean;
  setCreditsSeconds: (val: number) => void;
  voices: VoiceProfileRow[];
  jobs: CloneJobRow[];
  paymentOrders: PaymentOrderRow[];
  signedAudioUrls: Record<string, { wav?: string; mp3?: string }>;
  refSignedUrls: Record<string, string>;
  realtimeLive: boolean;
  loadingData: boolean;
  refreshData: () => Promise<void>;

  // Draft state preserved across pages
  draftTitle: string;
  setDraftTitle: (v: string) => void;
  draftScript: string;
  setDraftScript: (v: string) => void;
  draftLanguage: string;
  setDraftLanguage: (v: string) => void;
  draftEngine: VoiceEngineId;
  setDraftEngine: (v: VoiceEngineId) => void;
  draftExaggeration: number;
  setDraftExaggeration: (v: number) => void;
  draftCfgWeight: number;
  setDraftCfgWeight: (v: number) => void;
  draftVoiceId: string;
  setDraftVoiceId: (v: string) => void;

  // Projects (client-persisted per user)
  projects: StudioProject[];
  activeProjectId: string | null;
  setActiveProjectId: (id: string | null) => void;
  createProject: (title?: string, initial?: Partial<StudioProject>) => StudioProject;
  updateProject: (id: string, patch: Partial<StudioProject>) => void;
  deleteProject: (id: string) => void;

  // Favourites
  favouriteVoiceIds: string[];
  toggleFavouriteVoice: (id: string) => void;

  // Preferences & Theme
  themeMode: ThemeMode;
  setThemeMode: (m: ThemeMode) => void;
  resolvedTheme: "light" | "dark";
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (v: boolean) => void;
  reducedMotion: boolean;
  setReducedMotion: (v: boolean) => void;
  audioPrefs: AudioPrefs;
  setAudioPrefs: (patch: Partial<AudioPrefs>) => void;
  notifPrefs: NotifPrefs;
  setNotifPrefs: (patch: Partial<NotifPrefs>) => void;

  // Persistent Audio Player
  activeTrack: PersistentTrack | null;
  playTrack: (track: PersistentTrack) => void;
  clearTrack: () => void;

  // Notifications & Global Modals
  notifications: StudioNotification[];
  unreadCount: number;
  markAllNotificationsRead: () => void;
  pricingOpen: boolean;
  setPricingOpen: (v: boolean) => void;
  legalDoc: LegalDocKind;
  setLegalDoc: (d: LegalDocKind) => void;
  commandOpen: boolean;
  setCommandOpen: (v: boolean) => void;
  toast: { msg: string; kind: "success" | "error" | "info" } | null;
  showToast: (msg: string, kind?: "success" | "error" | "info") => void;

  // Backend mutations
  renameVoice: (id: string, name: string, refText: string) => Promise<boolean>;
  deleteVoice: (voice: VoiceProfileRow) => Promise<boolean>;
  deleteJob: (job: CloneJobRow) => Promise<boolean>;
  bulkDeleteJobs: (jobsToDelete: CloneJobRow[]) => Promise<void>;
  ensureVoicePreviewUrl: (voice: VoiceProfileRow) => Promise<string | null>;
  startGeneration: (params: {
    script: string;
    language: string;
    engine?: VoiceEngineId;
    exaggeration?: number;
    cfgWeight?: number;
    voiceId?: string;
    mediaFiles?: File[];
    saveVoiceName?: string;
    refText?: string;
    startSec?: string;
    endSec?: string;
    consentAttested: boolean;
  }) => Promise<string | null>;
}

const StudioContext = createContext<StudioContextValue | null>(null);

const DEFAULT_AUDIO_PREFS: AudioPrefs = {
  defaultLanguage: "English",
  defaultEngine: "auto",
  defaultExaggeration: 0.48,
  defaultCfgWeight: 0.45,
  defaultVoiceId: "",
  defaultSpeed: 1,
  defaultFormat: "mp3",
  autoplay: true,
};

const DEFAULT_NOTIF_PREFS: NotifPrefs = {
  completedGenerations: true,
  failedGenerations: true,
  accountActivity: true,
  billingReminders: true,
  productUpdates: false,
};

export function StudioProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [profile, setProfile] = useState<UserProfileRow | null>(null);
  const [creditsSeconds, setCreditsSeconds] = useState<number>(60);
  const [voices, setVoices] = useState<VoiceProfileRow[]>([]);
  const [jobs, setJobs] = useState<CloneJobRow[]>([]);
  const [paymentOrders, setPaymentOrders] = useState<PaymentOrderRow[]>([]);
  const [signedAudioUrls, setSignedAudioUrls] = useState<Record<string, { wav?: string; mp3?: string }>>({});
  const [refSignedUrls, setRefSignedUrls] = useState<Record<string, string>>({});
  const [realtimeLive, setRealtimeLive] = useState(false);
  const [loadingData, setLoadingData] = useState(false);

  // Drafts
  const [draftTitle, setDraftTitle] = useState("Untitled Script");
  const [draftScript, setDraftScript] = useState(SCRIPT_PRESETS[0].text);
  const [draftLanguage, setDraftLanguage] = useState<string>("English");
  const [draftEngine, setDraftEngine] = useState<VoiceEngineId>("auto");
  const [draftExaggeration, setDraftExaggeration] = useState<number>(0.48);
  const [draftCfgWeight, setDraftCfgWeight] = useState<number>(0.45);
  const [draftVoiceId, setDraftVoiceId] = useState<string>("");

  // Client-persisted state
  const [projects, setProjects] = useState<StudioProject[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [favouriteVoiceIds, setFavouriteVoiceIds] = useState<string[]>([]);
  const [themeMode, setThemeModeState] = useState<ThemeMode>("light");
  const [systemDark, setSystemDark] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsedState] = useState(false);
  const [reducedMotion, setReducedMotionState] = useState(false);
  const [audioPrefs, setAudioPrefsState] = useState<AudioPrefs>(DEFAULT_AUDIO_PREFS);
  const [notifPrefs, setNotifPrefsState] = useState<NotifPrefs>(DEFAULT_NOTIF_PREFS);

  // Persistent Player & Modals
  const [activeTrack, setActiveTrack] = useState<PersistentTrack | null>(null);
  const [readNotifIds, setReadNotifIds] = useState<string[]>([]);
  const [pricingOpen, setPricingOpen] = useState(false);
  const [legalDoc, setLegalDoc] = useState<LegalDocKind>(null);
  const [commandOpen, setCommandOpen] = useState(false);
  const [toast, setToast] = useState<{ msg: string; kind: "success" | "error" | "info" } | null>(null);

  const showToast = useCallback((msg: string, kind: "success" | "error" | "info" = "success") => {
    setToast({ msg, kind });
    window.setTimeout(() => {
      setToast((curr) => (curr?.msg === msg ? null : curr));
    }, 3600);
  }, []);

  // Auth listener
  useEffect(() => {
    const client = supabase;
    if (!client) {
      setAuthChecked(true);
      return;
    }
    client.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthChecked(true);
    });
    const { data: sub } = client.auth.onAuthStateChange((_ev, s) => {
      setSession(s);
      setAuthChecked(true);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  // Load persisted UI preferences
  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem("vc_theme") as ThemeMode | null;
      if (savedTheme === "light" || savedTheme === "dark" || savedTheme === "system") {
        setThemeModeState(savedTheme);
      }
      const savedCollapsed = localStorage.getItem("vc_sidebar_collapsed");
      if (savedCollapsed === "true") setSidebarCollapsedState(true);
      const savedRM = localStorage.getItem("vc_reduced_motion");
      if (savedRM === "true") setReducedMotionState(true);
      const savedAudio = localStorage.getItem("vc_audio_prefs");
      if (savedAudio) {
        const parsed = JSON.parse(savedAudio) as Partial<AudioPrefs>;
        setAudioPrefsState({ ...DEFAULT_AUDIO_PREFS, ...parsed });
        if (parsed.defaultLanguage) setDraftLanguage(parsed.defaultLanguage);
        if (
          parsed.defaultEngine === "auto" ||
          parsed.defaultEngine === "chatterbox" ||
          parsed.defaultEngine === "qwen3_tts"
        ) {
          setDraftEngine(parsed.defaultEngine);
        }
        if (typeof parsed.defaultExaggeration === "number") {
          setDraftExaggeration(parsed.defaultExaggeration);
        }
        if (typeof parsed.defaultCfgWeight === "number") {
          setDraftCfgWeight(parsed.defaultCfgWeight);
        }
        if (parsed.defaultVoiceId) setDraftVoiceId(parsed.defaultVoiceId);
      }
      const savedNotif = localStorage.getItem("vc_notif_prefs");
      if (savedNotif) {
        setNotifPrefsState({ ...DEFAULT_NOTIF_PREFS, ...(JSON.parse(savedNotif) as Partial<NotifPrefs>) });
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  // Load user-scoped projects & favourites
  useEffect(() => {
    const uid = session?.user?.id;
    if (!uid) return;
    try {
      const pRaw = localStorage.getItem(`vc_projects_${uid}`);
      if (pRaw) {
        setProjects(JSON.parse(pRaw) as StudioProject[]);
      } else {
        const starter: StudioProject = {
          id: crypto.randomUUID(),
          title: "Untitled Script",
          script: SCRIPT_PRESETS[0].text,
          language: "English",
          voiceId: "",
          updatedAt: new Date().toISOString(),
        };
        setProjects([starter]);
        localStorage.setItem(`vc_projects_${uid}`, JSON.stringify([starter]));
      }
      const fRaw = localStorage.getItem(`vc_fav_voices_${uid}`);
      if (fRaw) setFavouriteVoiceIds(JSON.parse(fRaw) as string[]);
      const rRaw = localStorage.getItem(`vc_read_notifs_${uid}`);
      if (rRaw) setReadNotifIds(JSON.parse(rRaw) as string[]);
    } catch {
      // ignore
    }
  }, [session?.user?.id]);

  // System dark mode listener + apply data-theme
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    setSystemDark(mq.matches);
    const handler = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  const resolvedTheme: "light" | "dark" =
    themeMode === "system" ? (systemDark ? "dark" : "light") : themeMode;

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", resolvedTheme);
  }, [resolvedTheme]);

  // Global Cmd/Ctrl+K shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const setThemeMode = useCallback((m: ThemeMode) => {
    setThemeModeState(m);
    try {
      localStorage.setItem("vc_theme", m);
    } catch {
      // ignore
    }
  }, []);

  const setSidebarCollapsed = useCallback((v: boolean) => {
    setSidebarCollapsedState(v);
    try {
      localStorage.setItem("vc_sidebar_collapsed", String(v));
    } catch {
      // ignore
    }
  }, []);

  const setReducedMotion = useCallback((v: boolean) => {
    setReducedMotionState(v);
    try {
      localStorage.setItem("vc_reduced_motion", String(v));
    } catch {
      // ignore
    }
  }, []);

  const setAudioPrefs = useCallback((patch: Partial<AudioPrefs>) => {
    setAudioPrefsState((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem("vc_audio_prefs", JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const setNotifPrefs = useCallback((patch: Partial<NotifPrefs>) => {
    setNotifPrefsState((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem("vc_notif_prefs", JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const resolveJobUrls = useCallback(async (job: CloneJobRow) => {
    const client = supabase;
    if (!client) return;
    const [wavRes, mp3Res, refRes] = await Promise.all([
      job.output_wav_path
        ? client.storage.from("voice-outputs").createSignedUrl(job.output_wav_path, 3600)
        : Promise.resolve({ data: null }),
      job.output_mp3_path
        ? client.storage.from("voice-outputs").createSignedUrl(job.output_mp3_path, 3600)
        : Promise.resolve({ data: null }),
      job.ref_storage_path
        ? client.storage.from("voice-uploads").createSignedUrl(job.ref_storage_path, 3600)
        : Promise.resolve({ data: null }),
    ]);
    setSignedAudioUrls((prev) => ({
      ...prev,
      [job.id]: {
        wav: wavRes.data?.signedUrl,
        mp3: mp3Res.data?.signedUrl,
      },
    }));
    if (refRes.data?.signedUrl) {
      setRefSignedUrls((prev) => ({ ...prev, [job.ref_storage_path]: refRes.data!.signedUrl }));
    }
  }, []);

  const refreshData = useCallback(async () => {
    const client = supabase;
    if (!client || !session?.user) return;
    setLoadingData(true);
    try {
      const [profRes, voicesRes, jobsRes, ordersRes] = await Promise.all([
        client.from("user_profiles").select("*").eq("id", session.user.id).single(),
        client.from("voice_profiles").select("*").order("created_at", { ascending: false }),
        client.from("clone_jobs").select("*").order("created_at", { ascending: false }).limit(50),
        client.from("payment_orders").select("*").order("created_at", { ascending: false }).limit(20),
      ]);
      if (profRes.data) {
        setProfile(profRes.data as UserProfileRow);
        setCreditsSeconds(profRes.data.credits_seconds);
      }
      if (voicesRes.data) setVoices(voicesRes.data as VoiceProfileRow[]);
      if (jobsRes.data) {
        const list = jobsRes.data as CloneJobRow[];
        setJobs(list);
        for (const job of list) {
          if (job.status === "completed") {
            void resolveJobUrls(job);
          }
        }
      }
      if (ordersRes.data) setPaymentOrders(ordersRes.data as PaymentOrderRow[]);
    } finally {
      setLoadingData(false);
    }
  }, [session?.user?.id, resolveJobUrls]);

  useEffect(() => {
    if (session?.user) void refreshData();
  }, [session?.user?.id, refreshData]);

  // Realtime sync
  useEffect(() => {
    const client = supabase;
    if (!client || !session?.user) {
      setRealtimeLive(false);
      return;
    }
    const uid = session.user.id;
    const channel = client
      .channel(`vc-studio-shell-${uid}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "clone_jobs", filter: `user_id=eq.${uid}` },
        () => {
          void refreshData();
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "user_profiles", filter: `id=eq.${uid}` },
        (payload) => {
          const nextCredits = (payload.new as { credits_seconds?: number }).credits_seconds;
          if (typeof nextCredits === "number") {
            setCreditsSeconds(nextCredits);
          }
        },
      )
      .subscribe((status) => {
        setRealtimeLive(status === "SUBSCRIBED");
      });

    return () => {
      setRealtimeLive(false);
      void client.removeChannel(channel);
    };
  }, [session?.user?.id, refreshData]);

  // Polling fallback when jobs active
  useEffect(() => {
    const hasActive = jobs.some((j) => j.status === "queued" || j.status === "processing");
    if (!hasActive || !session?.user) return;
    const t = setInterval(() => void refreshData(), 2000);
    return () => clearInterval(t);
  }, [jobs, session?.user?.id, refreshData]);

  const persistProjects = useCallback(
    (next: StudioProject[]) => {
      setProjects(next);
      const uid = session?.user?.id;
      if (uid) {
        try {
          localStorage.setItem(`vc_projects_${uid}`, JSON.stringify(next));
        } catch {
          // ignore
        }
      }
    },
    [session?.user?.id],
  );

  const createProject = useCallback(
    (title = "Untitled Project", initial?: Partial<StudioProject>): StudioProject => {
      const item: StudioProject = {
        id: crypto.randomUUID(),
        title,
        script: initial?.script ?? "",
        language: initial?.language ?? audioPrefs.defaultLanguage,
        voiceId: initial?.voiceId ?? audioPrefs.defaultVoiceId,
        updatedAt: new Date().toISOString(),
      };
      persistProjects([item, ...projects]);
      setActiveProjectId(item.id);
      return item;
    },
    [projects, persistProjects, audioPrefs.defaultLanguage, audioPrefs.defaultVoiceId],
  );

  const updateProject = useCallback(
    (id: string, patch: Partial<StudioProject>) => {
      persistProjects(
        projects.map((p) =>
          p.id === id ? { ...p, ...patch, updatedAt: new Date().toISOString() } : p,
        ),
      );
    },
    [projects, persistProjects],
  );

  const deleteProject = useCallback(
    (id: string) => {
      persistProjects(projects.filter((p) => p.id !== id));
      if (activeProjectId === id) setActiveProjectId(null);
    },
    [projects, persistProjects, activeProjectId],
  );

  const toggleFavouriteVoice = useCallback(
    (id: string) => {
      setFavouriteVoiceIds((prev) => {
        const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
        const uid = session?.user?.id;
        if (uid) {
          try {
            localStorage.setItem(`vc_fav_voices_${uid}`, JSON.stringify(next));
          } catch {
            // ignore
          }
        }
        return next;
      });
    },
    [session?.user?.id],
  );

  const ensureVoicePreviewUrl = useCallback(
    async (voice: VoiceProfileRow): Promise<string | null> => {
      if (refSignedUrls[voice.ref_storage_path]) {
        return refSignedUrls[voice.ref_storage_path];
      }
      const client = supabase;
      if (!client) return null;
      const { data } = await client.storage
        .from("voice-uploads")
        .createSignedUrl(voice.ref_storage_path, 3600);
      if (!data?.signedUrl) return null;
      setRefSignedUrls((prev) => ({ ...prev, [voice.ref_storage_path]: data.signedUrl }));
      return data.signedUrl;
    },
    [refSignedUrls],
  );

  const renameVoice = useCallback(
    async (id: string, name: string, refText: string): Promise<boolean> => {
      const client = supabase;
      if (!client || !name.trim()) return false;
      const { error } = await client
        .from("voice_profiles")
        .update({ name: name.trim(), ref_text: refText.trim() })
        .eq("id", id);
      if (error) {
        showToast(error.message, "error");
        return false;
      }
      showToast("Voice profile updated.");
      await refreshData();
      return true;
    },
    [refreshData, showToast],
  );

  const deleteVoice = useCallback(
    async (voice: VoiceProfileRow): Promise<boolean> => {
      const client = supabase;
      if (!client) return false;
      const { error } = await client.from("voice_profiles").delete().eq("id", voice.id);
      if (error) {
        showToast(error.message, "error");
        return false;
      }
      await client.storage.from("voice-uploads").remove([voice.ref_storage_path, ...(voice.additional_ref_paths ?? [])]);
      if (draftVoiceId === voice.id) setDraftVoiceId("");
      showToast(`Deleted "${voice.name}".`);
      await refreshData();
      return true;
    },
    [draftVoiceId, refreshData, showToast],
  );

  const deleteJob = useCallback(
    async (job: CloneJobRow): Promise<boolean> => {
      const client = supabase;
      if (!client) return false;
      const { error } = await client.from("clone_jobs").delete().eq("id", job.id);
      if (error) {
        showToast(error.message, "error");
        return false;
      }
      const paths = [job.output_wav_path, job.output_mp3_path].filter(Boolean) as string[];
      if (paths.length > 0) {
        await client.storage.from("voice-outputs").remove(paths);
      }
      if (activeTrack?.id === job.id) setActiveTrack(null);
      showToast("Generation deleted.");
      await refreshData();
      return true;
    },
    [activeTrack?.id, refreshData, showToast],
  );

  const bulkDeleteJobs = useCallback(
    async (jobsToDelete: CloneJobRow[]) => {
      const client = supabase;
      if (!client || jobsToDelete.length === 0) return;
      const ids = jobsToDelete.map((j) => j.id);
      const { error } = await client.from("clone_jobs").delete().in("id", ids);
      if (error) {
        showToast(error.message, "error");
        return;
      }
      const paths = jobsToDelete
        .flatMap((j) => [j.output_wav_path, j.output_mp3_path])
        .filter(Boolean) as string[];
      if (paths.length > 0) {
        await client.storage.from("voice-outputs").remove(paths);
      }
      showToast(`Removed ${jobsToDelete.length} items from history.`);
      await refreshData();
    },
    [refreshData, showToast],
  );

  const startGeneration = useCallback(
    async (params: {
      script: string;
      language: string;
      engine?: VoiceEngineId;
      exaggeration?: number;
      cfgWeight?: number;
      voiceId?: string;
      mediaFiles?: File[];
      saveVoiceName?: string;
      refText?: string;
      startSec?: string;
      endSec?: string;
      consentAttested: boolean;
    }): Promise<string | null> => {
      const client = supabase;
      if (!client || !session?.user) throw new Error("Please sign in first.");
      if (!params.consentAttested) {
        throw new Error("Please confirm speaker consent and voice ownership before generating.");
      }
      if (!params.script.trim()) {
        throw new Error("Please enter a narration script.");
      }
      const files = params.mediaFiles ?? [];
      if (!params.voiceId && files.length === 0) {
        throw new Error("Upload an audio/video clip, record with your mic, or pick a saved voice.");
      }

      let refPaths: string[] = [];
      let activeRefText = (params.refText || "").trim();
      let startSec = params.startSec ? Number(params.startSec) : null;
      let endSec = params.endSec ? Number(params.endSec) : null;

      if (params.voiceId) {
        const found = voices.find((voice) => voice.id === params.voiceId);
        if (!found) throw new Error("Selected voice profile not found.");
        refPaths = [found.ref_storage_path, ...(found.additional_ref_paths ?? [])];
        if (!activeRefText && found.ref_text) activeRefText = found.ref_text;
        startSec = found.ref_start_sec ?? null;
        endSec = found.ref_end_sec ?? null;
      } else {
        if (files.length > 4 || files.reduce((total, file) => total + file.size, 0) > 100 * 1024 * 1024) {
          throw new Error("Select up to four reference files totaling 100 MB or less.");
        }

        const storage = client.storage.from("voice-uploads");
        const uploadId = crypto.randomUUID();
        try {
          for (const [index, file] of files.entries()) {
            const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
            const path = `${session.user.id}/${uploadId}_${index}_${safeName}`;
            const { error } = await storage.upload(path, file, { upsert: false });
            if (error) throw new Error(error.message);
            refPaths.push(path);
          }

          if (params.saveVoiceName?.trim()) {
            const { error } = await client.from("voice_profiles").insert({
              user_id: session.user.id,
              name: params.saveVoiceName.trim(),
              ref_storage_path: refPaths[0],
              ...(refPaths.length > 1 ? { additional_ref_paths: refPaths.slice(1) } : {}),
              ...(startSec !== null ? { ref_start_sec: startSec } : {}),
              ...(endSec !== null ? { ref_end_sec: endSec } : {}),
              ref_text: activeRefText,
              consent_attested: true,
            });
            if (error) throw new Error(error.message);
          }
        } catch (error) {
          if (refPaths.length > 0) await storage.remove(refPaths);
          throw error;
        }
      }

      const { data, error: fnErr } = await client.functions.invoke("start-clone-job", {
        body: {
          script: params.script.trim(),
          ref_storage_path: refPaths[0],
          ...(refPaths.length > 1 ? { ref_storage_paths: refPaths } : {}),
          ref_text: activeRefText || null,
          language: params.language,
          engine: params.engine || "auto",
          exaggeration: typeof params.exaggeration === "number" ? params.exaggeration : null,
          cfg_weight: typeof params.cfgWeight === "number" ? params.cfgWeight : null,
          consent_attested: true,
          start_sec: startSec,
          end_sec: endSec,
        },
      });

      if (fnErr || !data?.job_id) {
        const msg = await extractFunctionError(fnErr, data, "Failed starting voice generation.");
        throw new Error(msg);
      }

      showToast("Voice generation queued on GPU.", "success");
      await refreshData();
      return String(data.job_id);
    },
    [session?.user, voices, refreshData, showToast],
  );

  const notifications = useMemo<StudioNotification[]>(() => {
    return jobs.slice(0, 10).map((job) => ({
      id: job.id,
      title:
        job.status === "completed"
          ? "Voiceover ready"
          : job.status === "failed"
            ? "Generation failed (refunded)"
            : `Job ${job.status}`,
      detail: job.script.slice(0, 72) + (job.script.length > 72 ? "…" : ""),
      time: new Date(job.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      kind: job.status === "completed" ? "success" : job.status === "failed" ? "error" : "info",
      read: readNotifIds.includes(job.id),
    }));
  }, [jobs, readNotifIds]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const markAllNotificationsRead = useCallback(() => {
    const ids = notifications.map((n) => n.id);
    setReadNotifIds(ids);
    const uid = session?.user?.id;
    if (uid) {
      try {
        localStorage.setItem(`vc_read_notifs_${uid}`, JSON.stringify(ids));
      } catch {
        // ignore
      }
    }
  }, [notifications, session?.user?.id]);

  const playTrack = useCallback((track: PersistentTrack) => {
    setActiveTrack(track);
  }, []);

  const clearTrack = useCallback(() => {
    setActiveTrack(null);
  }, []);

  return (
    <StudioContext.Provider
      value={{
        session,
        authChecked,
        profile,
        creditsSeconds,
        unlimitedGeneration: Boolean(session?.user.email_confirmed_at && session.user.email) &&
          session?.user.email?.toLowerCase() === session?.user.app_metadata.unlimited_generation_email,
        setCreditsSeconds,
        voices,
        jobs,
        paymentOrders,
        signedAudioUrls,
        refSignedUrls,
        realtimeLive,
        loadingData,
        refreshData,
        draftTitle,
        setDraftTitle,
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
        projects,
        activeProjectId,
        setActiveProjectId,
        createProject,
        updateProject,
        deleteProject,
        favouriteVoiceIds,
        toggleFavouriteVoice,
        themeMode,
        setThemeMode,
        resolvedTheme,
        sidebarCollapsed,
        setSidebarCollapsed,
        reducedMotion,
        setReducedMotion,
        audioPrefs,
        setAudioPrefs,
        notifPrefs,
        setNotifPrefs,
        activeTrack,
        playTrack,
        clearTrack,
        notifications,
        unreadCount,
        markAllNotificationsRead,
        pricingOpen,
        setPricingOpen,
        legalDoc,
        setLegalDoc,
        commandOpen,
        setCommandOpen,
        toast,
        showToast,
        renameVoice,
        deleteVoice,
        deleteJob,
        bulkDeleteJobs,
        ensureVoicePreviewUrl,
        startGeneration,
      }}
    >
      {children}
    </StudioContext.Provider>
  );
}

export function useStudio() {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error("useStudio must be used inside StudioProvider");
  return ctx;
}
