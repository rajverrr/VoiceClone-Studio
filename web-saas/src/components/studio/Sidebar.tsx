"use client";

import {
  ArrowRight,
  AudioWaveform,
  ChevronsLeft,
  ChevronsRight,
  FolderKanban,
  History,
  LayoutGrid,
  Library,
  Mic,
  Settings,
  X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BrandMark } from "../BrandMark";
import { useStudio } from "./StudioContext";

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const STUDIO_NAV = [
  { href: "/studio", label: "Overview", icon: LayoutGrid },
  { href: "/studio/voice-lab", label: "Voice Lab", icon: Mic, badge: "New" },
  { href: "/studio/tts", label: "Text to Speech", icon: AudioWaveform },
  { href: "/studio/voices", label: "Voice Library", icon: Library, countKey: "voices" as const },
  { href: "/studio/projects", label: "Projects", icon: FolderKanban },
  { href: "/studio/history", label: "History", icon: History },
  { href: "/studio/settings", label: "Settings", icon: Settings },
];

export function Sidebar({ mobileOpen, onCloseMobile }: SidebarProps) {
  const pathname = usePathname();
  const {
    sidebarCollapsed,
    setSidebarCollapsed,
    voices,
    setPricingOpen,
  } = useStudio();

  const renderContent = (isMobile: boolean) => {
    const collapsed = !isMobile && sidebarCollapsed;

    return (
      <div className="flex h-full flex-col justify-between bg-[var(--bg-elevated)]">
        <div>
          {/* Top Brand + Collapse Control */}
          <div
            className={`flex items-center border-b border-[var(--border-light)] px-4 py-4 ${
              collapsed ? "justify-center" : "justify-between"
            }`}
          >
            <Link
              href="/"
              onClick={onCloseMobile}
              title="Back to VoiceClone-Studio Home"
              className="group flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4800]"
            >
              <BrandMark className="h-5 w-7 shrink-0" />
              {!collapsed && (
                <span className="text-[17px] font-bold tracking-[-0.04em] text-[var(--text-primary)]">
                  voiceclone-studio.
                </span>
              )}
            </Link>

            {isMobile ? (
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation drawer"
                className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)]"
              >
                <X className="h-4 w-4" />
              </button>
            ) : (
              !collapsed && (
                <button
                  type="button"
                  onClick={() => setSidebarCollapsed(true)}
                  aria-label="Collapse sidebar"
                  title="Collapse sidebar"
                  className="rounded-lg p-1.5 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]"
                >
                  <ChevronsLeft className="h-4 w-4" />
                </button>
              )
            )}
          </div>

          {collapsed && !isMobile && (
            <div className="flex justify-center border-b border-[var(--border-light)] py-2.5">
              <button
                type="button"
                onClick={() => setSidebarCollapsed(false)}
                aria-label="Expand sidebar"
                title="Expand sidebar"
                className="rounded-lg p-1.5 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]"
              >
                <ChevronsRight className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Section label */}
          {!collapsed && (
            <div className="px-5 pt-5 pb-2 font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-[var(--text-secondary)]">
              VOICE STUDIO
            </div>
          )}

          {/* Nav List */}
          <nav
            aria-label="Studio sidebar"
            className={`space-y-1 px-3 ${collapsed ? "pt-4" : "pt-1"}`}
          >
            {STUDIO_NAV.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/studio"
                  ? pathname === "/studio"
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onCloseMobile}
                  title={collapsed ? item.label : undefined}
                  className={`group relative flex items-center rounded-xl px-3 py-2.5 text-[13px] font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4800] ${
                    collapsed ? "justify-center" : "justify-between"
                  } ${
                    active
                      ? "bg-[#141414] text-[#FAF7F2] shadow-sm"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#FF4800]"
                    />
                  )}
                  <span className="flex items-center gap-3">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? "text-[#FF4800]" : "text-current"
                      }`}
                      aria-hidden="true"
                    />
                    {!collapsed && <span>{item.label}</span>}
                  </span>

                  {!collapsed && item.badge && (
                    <span
                      className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                        active
                          ? "bg-[#FF4800] text-white"
                          : "bg-[#FF4800]/12 text-[#FF4800]"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}

                  {!collapsed && item.countKey === "voices" && (
                    <span
                      className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                        active
                          ? "bg-white/10 text-[#FAF7F2]"
                          : "bg-[var(--bg-secondary)] text-[var(--text-secondary)]"
                      }`}
                    >
                      {voices.length}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Bottom Monochrome Upgrade Card (matching reference screenshot) */}
        <div className="p-3">
          {collapsed ? (
            <button
              type="button"
              onClick={() => setPricingOpen(true)}
              title="Upgrade / Buy Minutes"
              aria-label="Upgrade / Buy Minutes"
              className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-[#141414] text-[#FF4800] transition-transform hover:scale-105"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setPricingOpen(true)}
              className="group relative block w-full overflow-hidden rounded-2xl border border-[var(--border-dark)] bg-[#141414] p-4 text-left text-[#FAF7F2] transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4800]"
            >
              <div className="relative h-24 w-full overflow-hidden rounded-xl bg-[#0C0C0C]">
                <Image
                  src="/images/creator-headphones.jpg"
                  alt="Studio headphones upgrade card"
                  fill
                  sizes="220px"
                  className="object-cover opacity-80 transition-transform duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#141414] via-transparent to-transparent" />
              </div>

              <div className="mt-3 flex items-end justify-between gap-2">
                <div>
                  <div className="text-[13px] font-semibold leading-tight text-white">
                    Upgrade to
                    <br />
                    Pro Studio
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-[#9C9790]">
                    Add pay-as-you-go minutes anytime.
                  </p>
                </div>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#FF4800] text-white transition-transform duration-200 group-hover:translate-x-0.5">
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </div>
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Collapsible Rail */}
      <aside
        className={`hidden shrink-0 border-r border-[var(--border-light)] transition-[width] duration-200 lg:block ${
          sidebarCollapsed ? "w-[74px]" : "w-[236px]"
        }`}
      >
        <div className="sticky top-0 h-screen">{renderContent(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            onClick={onCloseMobile}
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-[264px] border-r border-[var(--border-light)] shadow-2xl">
            {renderContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
