"use client";

import {
  Bell,
  CheckCircle2,
  CreditCard,
  Download,
  HelpCircle,
  KeyRound,
  Lock,
  Palette,
  Shield,
  Sliders,
  User,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ConfirmationDialog } from "@/components/studio/ConfirmationDialog";
import { useStudio, type ThemeMode } from "@/components/studio/StudioContext";
import { VOICE_ENGINES, formatSeconds, type VoiceEngineId } from "@/lib/packs";
import { supabase } from "@/lib/supabase";

type SettingsTab =
  | "profile"
  | "appearance"
  | "audio"
  | "billing"
  | "usage"
  | "notifications"
  | "security"
  | "privacy"
  | "support";

const TABS: { id: SettingsTab; label: string; icon: typeof User }[] = [
  { id: "profile", label: "Profile & Account", icon: User },
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "audio", label: "Audio Preferences", icon: Sliders },
  { id: "billing", label: "Billing & Credits", icon: CreditCard },
  { id: "usage", label: "Usage", icon: Zap },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "security", label: "Security", icon: Lock },
  { id: "privacy", label: "Privacy & Voice Data", icon: Shield },
  { id: "support", label: "Help & Support", icon: HelpCircle },
];

function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 py-3">
      <div>
        <div className="text-sm font-medium text-[var(--text-primary)]">{label}</div>
        {hint && <div className="mt-0.5 text-xs text-[var(--text-secondary)]">{hint}</div>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
          checked ? "bg-[#FF4800]" : "bg-[var(--border-light)]"
        }`}
      >
        <span
          className={`block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
            checked ? "translate-x-5.5" : "translate-x-0.5"
          }`}
        />
      </button>
    </label>
  );
}

export default function SettingsPage() {
  const {
    session,
    profile,
    creditsSeconds,
    voices,
    jobs,
    paymentOrders,
    themeMode,
    setThemeMode,
    sidebarCollapsed,
    setSidebarCollapsed,
    reducedMotion,
    setReducedMotion,
    audioPrefs,
    setAudioPrefs,
    notifPrefs,
    setNotifPrefs,
    setPricingOpen,
    setLegalDoc,
    showToast,
  } = useStudio();

  const [tab, setTab] = useState<SettingsTab>("profile");
  const [fullName, setFullName] = useState(
    (session?.user?.user_metadata?.full_name as string | undefined) || "",
  );
  const [savingProfile, setSavingProfile] = useState(false);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPass, setSavingPass] = useState(false);
  const [signOutOthersOpen, setSignOutOthersOpen] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const p = new URLSearchParams(window.location.search).get("tab") as SettingsTab | null;
      if (p && TABS.some((t) => t.id === p)) setTab(p);
    }
  }, []);

  const supportEmail = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@voiceclone-studio.in";
  const completedJobs = jobs.filter((j) => j.status === "completed");
  const totalChargedSec = completedJobs.reduce((s, j) => s + Number(j.credits_charged || 0), 0);
  const totalDurationSec = completedJobs.reduce((s, j) => s + Number(j.duration_sec || 0), 0);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setSavingProfile(true);
    const { error } = await supabase.auth.updateUser({
      data: { full_name: fullName.trim() },
    });
    setSavingProfile(false);
    if (error) {
      showToast(error.message, "error");
    } else {
      showToast("Profile updated.");
    }
  }

  async function handleUpdatePassword(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    if (newPassword.length < 6) {
      showToast("Password must be at least 6 characters.", "error");
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast("Passwords do not match.", "error");
      return;
    }
    setSavingPass(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setSavingPass(false);
    if (error) {
      showToast(error.message, "error");
    } else {
      setNewPassword("");
      setConfirmPassword("");
      showToast("Password updated.");
    }
  }

  function handleExportData() {
    const payload = {
      exportedAt: new Date().toISOString(),
      account: { id: session?.user?.id, email: session?.user?.email, credits_seconds: creditsSeconds },
      voices,
      jobs,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `voiceclone_studio_export_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Exported account metadata JSON.");
  }

  return (
    <div className="space-y-7">
      <div className="border-b border-[var(--border-light)] pb-6">
        <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--text-secondary)]">
          07 / SETTINGS
        </div>
        <h1 className="mt-2 text-4xl font-bold tracking-[-0.04em] sm:text-5xl">
          Studio{" "}
          <span className="font-serif-editorial italic font-normal text-[#FF4800]">
            Settings.
          </span>
        </h1>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Secondary Settings Navigation */}
        <nav aria-label="Settings sections" className="space-y-1 lg:col-span-3">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-xs font-medium transition-colors ${
                  active
                    ? "bg-[#141414] text-[#FAF7F2]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? "text-[#FF4800]" : "text-current"}`} />
                {t.label}
              </button>
            );
          })}
        </nav>

        {/* Focused Content Area */}
        <div className="rounded-2xl border border-[var(--border-light)] bg-[var(--bg-elevated)] p-6 sm:p-8 lg:col-span-9">
          {tab === "profile" && (
            <form onSubmit={handleSaveProfile} className="space-y-6">
              <div>
                <h2 className="text-xl font-bold">Profile &amp; Account</h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Manage your display name and review your authenticated Supabase account details.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="set-fullname" className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                    Full Name
                  </label>
                  <input
                    id="set-fullname"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Your name…"
                    className="w-full rounded-xl border border-[var(--border-light)] bg-[var(--bg-primary)] px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                    Email Address
                  </label>
                  <input
                    type="email"
                    disabled
                    value={session?.user?.email || ""}
                    className="w-full rounded-xl border border-[var(--border-light)] bg-[var(--bg-secondary)] px-3.5 py-2.5 text-sm text-[var(--text-secondary)]"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-[var(--border-light)] bg-[var(--bg-primary)] p-4 text-xs">
                <div className="flex justify-between py-1">
                  <span className="text-[var(--text-secondary)]">User ID</span>
                  <span className="font-mono">{session?.user?.id}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-[var(--text-secondary)]">Account Created</span>
                  <span className="font-mono">
                    {profile?.created_at
                      ? new Date(profile.created_at).toLocaleDateString()
                      : "Active"}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={savingProfile}
                className="rounded-xl bg-[#FF4800] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#E63F00] disabled:opacity-50"
              >
                {savingProfile ? "Saving…" : "Save Changes"}
              </button>
            </form>
          )}

          {tab === "appearance" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold">Appearance</h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Choose between Warm Ivory, Studio Charcoal, or follow your OS theme.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                {(
                  [
                    { id: "light", label: "Ivory Studio", bg: "bg-[#F4EFE8]", bar: "bg-[#141414]" },
                    { id: "dark", label: "Charcoal Dark", bg: "bg-[#141414]", bar: "bg-[#FF4800]" },
                    { id: "system", label: "System Default", bg: "bg-gradient-to-r from-[#F4EFE8] to-[#141414]", bar: "bg-[#FF4800]" },
                  ] as const
                ).map((item) => {
                  const active = themeMode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setThemeMode(item.id as ThemeMode)}
                      className={`rounded-2xl border p-3 text-left transition-all ${
                        active
                          ? "border-[#FF4800] ring-2 ring-[#FF4800]/25"
                          : "border-[var(--border-light)] hover:border-[var(--text-secondary)]"
                      }`}
                    >
                      <div className={`h-20 rounded-xl border border-[var(--border-light)] p-3 ${item.bg}`}>
                        <div className={`h-2.5 w-14 rounded-full ${item.bar}`} />
                      </div>
                      <div className="mt-2.5 flex items-center justify-between text-xs font-semibold">
                        <span>{item.label}</span>
                        {active && <CheckCircle2 className="h-4 w-4 text-[#FF4800]" />}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="divide-y divide-[var(--border-light)] border-t border-[var(--border-light)] pt-2">
                <Toggle
                  label="Collapse sidebar by default"
                  hint="Show compact icon rail across Studio pages."
                  checked={sidebarCollapsed}
                  onChange={setSidebarCollapsed}
                />
                <Toggle
                  label="Prefer reduced motion"
                  hint="Minimize UI transitions and background animations."
                  checked={reducedMotion}
                  onChange={setReducedMotion}
                />
              </div>
            </div>
          )}

          {tab === "audio" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold">Audio Preferences</h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Defaults applied automatically across Voice Lab and Text to Speech.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                    Default Language
                  </label>
                  <select
                    value={audioPrefs.defaultLanguage}
                    onChange={(e) =>
                      setAudioPrefs({ defaultLanguage: e.target.value as "English" | "Hindi" | "Auto" })
                    }
                    className="w-full rounded-xl border border-[var(--border-light)] bg-[var(--bg-primary)] px-3 py-2.5 text-sm"
                  >
                    <option value="English">English</option>
                    <option value="Hindi">Hindi</option>
                    <option value="Auto">Auto / Hinglish</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                    Default Voice Engine
                  </label>
                  <select
                    value={audioPrefs.defaultEngine}
                    onChange={(e) =>
                      setAudioPrefs({ defaultEngine: e.target.value as VoiceEngineId })
                    }
                    className="w-full rounded-xl border border-[var(--border-light)] bg-[var(--bg-primary)] px-3 py-2.5 text-sm"
                  >
                    {VOICE_ENGINES.map((eng) => (
                      <option key={eng.id} value={eng.id}>
                        {eng.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                    Default Voice
                  </label>
                  <select
                    value={audioPrefs.defaultVoiceId}
                    onChange={(e) => setAudioPrefs({ defaultVoiceId: e.target.value })}
                    className="w-full rounded-xl border border-[var(--border-light)] bg-[var(--bg-primary)] px-3 py-2.5 text-sm"
                  >
                    <option value="">None (ask each time)</option>
                    {voices.map((v) => (
                      <option key={v.id} value={v.id}>{v.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                    Default Export Format
                  </label>
                  <select
                    value={audioPrefs.defaultFormat}
                    onChange={(e) => setAudioPrefs({ defaultFormat: e.target.value as "mp3" | "wav" })}
                    className="w-full rounded-xl border border-[var(--border-light)] bg-[var(--bg-primary)] px-3 py-2.5 text-sm"
                  >
                    <option value="mp3">MP3 (192 kbps)</option>
                    <option value="wav">WAV (24 kHz PCM 16)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                    Default Playback Speed ({audioPrefs.defaultSpeed.toFixed(2)}x)
                  </label>
                  <input
                    type="range"
                    min="0.75"
                    max="1.5"
                    step="0.05"
                    value={audioPrefs.defaultSpeed}
                    onChange={(e) => setAudioPrefs({ defaultSpeed: Number(e.target.value) })}
                    className="studio-slider mt-2 w-full"
                  />
                </div>
              </div>

              <div className="border-t border-[var(--border-light)] pt-2">
                <Toggle
                  label="Autoplay when pinning track to bottom player"
                  checked={audioPrefs.autoplay}
                  onChange={(v) => setAudioPrefs({ autoplay: v })}
                />
              </div>
            </div>
          )}

          {tab === "billing" && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold">Billing &amp; Credits</h2>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    Pay-as-you-go minute packs via Razorpay. Credits never expire.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPricingOpen(true)}
                  className="rounded-xl bg-[#FF4800] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#E63F00]"
                >
                  Buy Minutes
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-[var(--border-light)] bg-[var(--bg-primary)] p-4">
                  <div className="font-mono text-[11px] uppercase text-[var(--text-secondary)]">Current Plan</div>
                  <div className="mt-1 text-lg font-bold">Pay-As-You-Go</div>
                </div>
                <div className="rounded-xl border border-[var(--border-light)] bg-[var(--bg-primary)] p-4">
                  <div className="font-mono text-[11px] uppercase text-[var(--text-secondary)]">Remaining Credits</div>
                  <div className="mt-1 text-lg font-bold tabular-nums">{formatSeconds(creditsSeconds)}</div>
                </div>
              </div>

              <div>
                <h3 className="mb-3 text-sm font-semibold">Payment Order History</h3>
                {paymentOrders.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[var(--border-light)] p-6 text-center text-xs text-[var(--text-secondary)]">
                    No credit pack purchases yet. Your account is currently using the 60s free trial.
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--border-light)] rounded-xl border border-[var(--border-light)]">
                    {paymentOrders.map((order) => (
                      <div key={order.id} className="flex items-center justify-between px-4 py-3 text-xs">
                        <div>
                          <div className="font-semibold capitalize">{order.pack_id} Pack</div>
                          <div className="font-mono text-[11px] text-[var(--text-secondary)]">
                            {new Date(order.created_at).toLocaleDateString()} · {order.razorpay_order_id}
                          </div>
                        </div>
                        <div className="text-right font-mono">
                          <div className="font-semibold">₹{(order.amount_inr_paise / 100).toFixed(0)}</div>
                          <div className="text-[10px] uppercase text-[#FF4800]">{order.status}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === "usage" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold">Account Usage</h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Live consumption metrics directly from your Supabase credit ledger.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-xl border border-[var(--border-light)] bg-[var(--bg-primary)] p-4">
                  <div className="font-mono text-[11px] uppercase text-[var(--text-secondary)]">Credits Consumed</div>
                  <div className="mt-1 text-2xl font-bold tabular-nums">{formatSeconds(totalChargedSec)}</div>
                </div>
                <div className="rounded-xl border border-[var(--border-light)] bg-[var(--bg-primary)] p-4">
                  <div className="font-mono text-[11px] uppercase text-[var(--text-secondary)]">Remaining Balance</div>
                  <div className="mt-1 text-2xl font-bold tabular-nums">{formatSeconds(creditsSeconds)}</div>
                </div>
                <div className="rounded-xl border border-[var(--border-light)] bg-[var(--bg-primary)] p-4">
                  <div className="font-mono text-[11px] uppercase text-[var(--text-secondary)]">Audio Rendered</div>
                  <div className="mt-1 text-2xl font-bold tabular-nums">{formatSeconds(totalDurationSec)}</div>
                </div>
              </div>
            </div>
          )}

          {tab === "notifications" && (
            <div className="space-y-4">
              <div>
                <h2 className="text-xl font-bold">Notifications</h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Choose which studio events appear in your notification feed.
                </p>
              </div>
              <div className="divide-y divide-[var(--border-light)]">
                <Toggle
                  label="Completed generations"
                  checked={notifPrefs.completedGenerations}
                  onChange={(v) => setNotifPrefs({ completedGenerations: v })}
                />
                <Toggle
                  label="Failed generations & automatic refunds"
                  checked={notifPrefs.failedGenerations}
                  onChange={(v) => setNotifPrefs({ failedGenerations: v })}
                />
                <Toggle
                  label="Account activity"
                  checked={notifPrefs.accountActivity}
                  onChange={(v) => setNotifPrefs({ accountActivity: v })}
                />
                <Toggle
                  label="Low credit balance reminders"
                  checked={notifPrefs.billingReminders}
                  onChange={(v) => setNotifPrefs({ billingReminders: v })}
                />
                <Toggle
                  label="Product updates"
                  checked={notifPrefs.productUpdates}
                  onChange={(v) => setNotifPrefs({ productUpdates: v })}
                />
              </div>
            </div>
          )}

          {tab === "security" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold">Security</h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Update your password or sign out of other active browser sessions.
                </p>
              </div>

              <form onSubmit={handleUpdatePassword} className="max-w-md space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    New Password
                  </label>
                  <input
                    type="password"
                    minLength={6}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-light)] bg-[var(--bg-primary)] px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Confirm New Password
                  </label>
                  <input
                    type="password"
                    minLength={6}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-light)] bg-[var(--bg-primary)] px-3.5 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingPass}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#141414] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#FF4800] disabled:opacity-50"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  {savingPass ? "Updating…" : "Update Password"}
                </button>
              </form>

              <div className="border-t border-[var(--border-light)] pt-5">
                <button
                  type="button"
                  onClick={() => setSignOutOthersOpen(true)}
                  className="rounded-xl border border-[var(--border-light)] px-4 py-2 text-xs font-semibold hover:border-[#D64545] hover:text-[#D64545]"
                >
                  Sign Out Other Sessions
                </button>
              </div>
            </div>
          )}

          {tab === "privacy" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold">Privacy &amp; Voice Data</h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Control your saved voice samples, retention policy, and exportable metadata.
                </p>
              </div>

              <div className="space-y-3 rounded-xl border border-[var(--border-light)] bg-[var(--bg-primary)] p-4 text-xs leading-relaxed text-[var(--text-secondary)]">
                <p>
                  <strong className="text-[var(--text-primary)]">Automatic Temporary Purge:</strong>{" "}
                  One-off uploaded voice/video clips not saved as a voice profile are automatically deleted from Supabase Storage when synthesis completes.
                </p>
                <p>
                  <strong className="text-[var(--text-primary)]">Saved Voice Profiles ({voices.length}):</strong>{" "}
                  You can inspect, rename, or permanently delete any saved voice profile at any time from{" "}
                  <Link href="/studio/voices" className="text-[#FF4800] underline">Voice Library</Link>.
                </p>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={handleExportData}
                  className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-light)] px-4 py-2.5 text-xs font-semibold hover:bg-[var(--bg-secondary)]"
                >
                  <Download className="h-3.5 w-3.5 text-[#FF4800]" />
                  Export Account Metadata (JSON)
                </button>

                <a
                  href={`mailto:${supportEmail}?subject=Account%20Deletion%20Request`}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#D64545]/40 px-4 py-2.5 text-xs font-semibold text-[#D64545] hover:bg-[#D64545]/10"
                >
                  Request Permanent Account Deletion
                </a>
              </div>
            </div>
          )}

          {tab === "support" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold">Help &amp; Support</h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Keyboard shortcuts, legal documentation, and direct support contact.
                </p>
              </div>

              <div className="rounded-xl border border-[var(--border-light)] bg-[var(--bg-primary)] p-4">
                <div className="mb-3 font-mono text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                  Keyboard Shortcuts
                </div>
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span>Open Global Search / Command Palette</span>
                    <kbd className="rounded border border-[var(--border-light)] bg-[var(--bg-elevated)] px-2 py-0.5 font-mono">⌘ / Ctrl + K</kbd>
                  </div>
                  <div className="flex justify-between">
                    <span>Generate Voiceover (in Voice Lab when ready)</span>
                    <kbd className="rounded border border-[var(--border-light)] bg-[var(--bg-elevated)] px-2 py-0.5 font-mono">⌘ / Ctrl + Enter</kbd>
                  </div>
                  <div className="flex justify-between">
                    <span>Close active modal or drawer</span>
                    <kbd className="rounded border border-[var(--border-light)] bg-[var(--bg-elevated)] px-2 py-0.5 font-mono">Esc</kbd>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <a
                  href={`mailto:${supportEmail}`}
                  className="rounded-xl bg-[#FF4800] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#E63F00]"
                >
                  Email Support ({supportEmail})
                </a>
                {(["pricing", "privacy", "terms", "refunds", "contact"] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setLegalDoc(d)}
                    className="rounded-xl border border-[var(--border-light)] px-3.5 py-2.5 text-xs font-semibold capitalize hover:bg-[var(--bg-secondary)]"
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <ConfirmationDialog
        open={signOutOthersOpen}
        title="Sign out other sessions?"
        description="This revokes all other active sessions on other devices while keeping this browser signed in."
        confirmLabel="Sign Out Others"
        destructive={false}
        onCancel={() => setSignOutOthersOpen(false)}
        onConfirm={async () => {
          await supabase?.auth.signOut({ scope: "others" });
          setSignOutOthersOpen(false);
          showToast("Signed out all other sessions.");
        }}
      />
    </div>
  );
}
