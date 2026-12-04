"use client";

import {
  Bell,
  Check,
  CreditCard,
  HelpCircle,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  Sparkles,
  Sun,
  User,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { formatSeconds } from "../../lib/packs";
import { supabase } from "../../lib/supabase";
import { useStudio } from "./StudioContext";

interface TopbarProps {
  onOpenMobileNav: () => void;
}

const TOP_LINKS = [
  { href: "/studio", label: "Studio", match: (p: string) => p === "/studio" || p === "/studio/voice-lab" || p === "/studio/tts" },
  { href: "/#technology", label: "Playground", match: () => false },
  { href: "/studio/voices", label: "Voices", match: (p: string) => p.startsWith("/studio/voices") },
  { href: "/studio/projects", label: "Projects", match: (p: string) => p.startsWith("/studio/projects") },
];

export function Topbar({ onOpenMobileNav }: TopbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    session,
    creditsSeconds,
    unlimitedGeneration,
    realtimeLive,
    notifications,
    unreadCount,
    markAllNotificationsRead,
    setPricingOpen,
    setCommandOpen,
    themeMode,
    setThemeMode,
  } = useStudio();

  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);
  const profileRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const userName =
    (session?.user?.user_metadata?.full_name as string | undefined) ||
    session?.user?.email?.split("@")[0] ||
    "Creator";
  const initials = userName.slice(0, 1).toUpperCase();
  const creditPct = Math.min(100, Math.round((creditsSeconds / 60) * 100));

  async function handleSignOut() {
    setProfileOpen(false);
    await supabase?.auth.signOut();
    router.push("/login");
  }

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border-light)] bg-[var(--bg-primary)]/90 backdrop-blur-md">
      <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-7">
        {/* Left: Mobile drawer button + Top links */}
        <div className="flex items-center gap-5">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open menu"
            className="rounded-xl border border-[var(--border-light)] p-2 text-[var(--text-primary)] lg:hidden"
          >
            <Menu className="h-4 w-4" />
          </button>

          <nav aria-label="Workspace top links" className="hidden items-center gap-6 md:flex">
            {TOP_LINKS.map((item) => {
              const active = item.match(pathname);
              return (
                <Link
                  key={item.label}
                  href={item.href}
                  className={`relative py-1 text-[13px] font-medium transition-colors ${
                    active
                      ? "text-[var(--text-primary)]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {item.label}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full bg-[#FF4800]"
                    />
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Right: Search + Credits + Sync + Upgrade + Notifications + Profile */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            className="hidden items-center gap-2 rounded-xl border border-[var(--border-light)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs text-[var(--text-secondary)] transition-colors hover:border-[var(--text-secondary)] hover:text-[var(--text-primary)] sm:inline-flex"
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Search voices, projects…</span>
            <kbd className="ml-2 rounded-md border border-[var(--border-light)] bg-[var(--bg-secondary)] px-1.5 py-0.5 font-mono text-[10px]">
              ⌘K
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            aria-label="Global search"
            className="rounded-xl border border-[var(--border-light)] bg-[var(--bg-elevated)] p-2 text-[var(--text-secondary)] sm:hidden"
          >
            <Search className="h-4 w-4" />
          </button>

          {/* Credits Pill */}
          <button
            type="button"
            onClick={() => { if (!unlimitedGeneration) setPricingOpen(true); }}
            disabled={unlimitedGeneration}
            title={realtimeLive ? "Realtime sync active" : "Polling sync"}
            className="flex items-center gap-2 rounded-xl border border-[var(--border-light)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[#FF4800]/60"
          >
            <Zap className="h-3.5 w-3.5 text-[#FF4800]" aria-hidden="true" />
            <span className="font-mono text-[11px] font-semibold tabular-nums">
              {unlimitedGeneration ? "Unlimited generation" : `${formatSeconds(creditsSeconds)} left`}
            </span>
            {!unlimitedGeneration && <span className="hidden h-1.5 w-12 overflow-hidden rounded-full bg-[var(--bg-secondary)] xl:block">
              <span
                style={{ width: `${creditPct}%` }}
                className="block h-full rounded-full bg-[#FF4800]"
              />
            </span>}
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                realtimeLive ? "bg-[#27865A]" : "bg-[var(--text-secondary)]"
              }`}
              aria-hidden="true"
            />
          </button>

          {/* Upgrade CTA */}
          <button
            type="button"
            onClick={() => setPricingOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF4800] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#E63F00]"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Upgrade</span>
          </button>

          {/* Notifications Dropdown */}
          <div ref={notifRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setNotifOpen((v) => !v);
                setProfileOpen(false);
              }}
              aria-label="Notifications"
              className="relative rounded-xl border border-[var(--border-light)] bg-[var(--bg-elevated)] p-2 text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-secondary)]"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#FF4800]" />
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-[var(--border-light)] bg-[var(--bg-elevated)] p-3 shadow-xl">
                <div className="flex items-center justify-between border-b border-[var(--border-light)] pb-2.5">
                  <span className="text-xs font-semibold">Activity &amp; Renders</span>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#FF4800] hover:underline"
                    >
                      <Check className="h-3 w-3" /> Mark all read
                    </button>
                  )}
                </div>

                {notifications.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[var(--text-secondary)]">
                    No activity yet. Render your first voiceover in Voice Lab.
                  </p>
                ) : (
                  <ul className="mt-2 max-h-64 space-y-1.5 overflow-y-auto">
                    {notifications.map((n) => (
                      <li
                        key={n.id}
                        className="rounded-xl px-2.5 py-2 text-xs transition-colors hover:bg-[var(--bg-secondary)]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[var(--text-primary)]">{n.title}</span>
                          <span className="font-mono text-[10px] text-[var(--text-secondary)]">
                            {n.time}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-[var(--text-secondary)]">
                          {n.detail}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* Profile Avatar & Menu */}
          <div ref={profileRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setProfileOpen((v) => !v);
                setNotifOpen(false);
              }}
              aria-label="Open profile menu"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[#141414] font-mono text-xs font-semibold text-[#FAF7F2] ring-1 ring-[var(--border-light)] transition-transform hover:scale-105"
            >
              {initials}
            </button>

            {profileOpen && (
              <div className="absolute right-0 mt-2 w-60 rounded-2xl border border-[var(--border-light)] bg-[var(--bg-elevated)] p-2 shadow-xl">
                <div className="border-b border-[var(--border-light)] px-3 py-2.5">
                  <div className="truncate text-xs font-semibold">{userName}</div>
                  <div className="truncate font-mono text-[11px] text-[var(--text-secondary)]">
                    {session?.user?.email}
                  </div>
                </div>

                <div className="py-1.5 text-xs">
                  <Link
                    href="/studio/settings?tab=profile"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 hover:bg-[var(--bg-secondary)]"
                  >
                    <User className="h-3.5 w-3.5 text-[var(--text-secondary)]" /> My Account
                  </Link>
                  <Link
                    href="/studio/settings"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 hover:bg-[var(--bg-secondary)]"
                  >
                    <Settings className="h-3.5 w-3.5 text-[var(--text-secondary)]" /> Settings
                  </Link>
                  <Link
                    href="/studio/settings?tab=billing"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 hover:bg-[var(--bg-secondary)]"
                  >
                    <CreditCard className="h-3.5 w-3.5 text-[var(--text-secondary)]" /> Billing
                  </Link>
                  <button
                    type="button"
                    onClick={() =>
                      setThemeMode(themeMode === "dark" ? "light" : "dark")
                    }
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 hover:bg-[var(--bg-secondary)]"
                  >
                    <span className="flex items-center gap-2.5">
                      {themeMode === "dark" ? (
                        <Sun className="h-3.5 w-3.5 text-[#FF4800]" />
                      ) : (
                        <Moon className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                      )}
                      Appearance
                    </span>
                    <span className="font-mono text-[10px] uppercase text-[var(--text-secondary)]">
                      {themeMode}
                    </span>
                  </button>
                  <Link
                    href="/studio/settings?tab=support"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 hover:bg-[var(--bg-secondary)]"
                  >
                    <HelpCircle className="h-3.5 w-3.5 text-[var(--text-secondary)]" /> Help &amp; Support
                  </Link>
                </div>

                <div className="border-t border-[var(--border-light)] pt-1.5">
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#D64545] hover:bg-[#D64545]/10"
                  >
                    <LogOut className="h-3.5 w-3.5" /> Sign Out
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
