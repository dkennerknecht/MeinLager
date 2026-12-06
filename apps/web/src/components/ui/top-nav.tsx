"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Bell, ChevronDown, LogOut, Menu, MoonStar, Search, Settings, SunMedium } from "lucide-react";

import { useSession } from "@/components/ui/session-provider";
import { useThemeSettings } from "@/components/ui/theme-provider";
import { useUserProfile } from "@/features/settings/hooks";
import { getApiUrl } from "@/lib/env";

export function TopNav({
  mobileNavId,
  mobileNavOpen = false,
  onOpenMenu,
  onToggleSidebar,
  sidebarCollapsed = false
}: {
  mobileNavId?: string;
  mobileNavOpen?: boolean;
  onOpenMenu?: () => void;
  onToggleSidebar?: () => void;
  sidebarCollapsed?: boolean;
}) {
  const router = useRouter();
  const { session, logout } = useSession();
  const { data: profile } = useUserProfile(Boolean(session));
  const { settings, resolvedMode, updateSettings, isSaving } = useThemeSettings();
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement | null>(null);

  const username = session?.user.email?.split("@")[0] ?? "MeinLager";
  const initials = username
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("")
    .slice(0, 2);
  const isDark = resolvedMode === "DARK";
  const profileMeta = useMemo(() => session?.user.email ?? "", [session?.user.email]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (!profileRef.current) {
        return;
      }
      if (!profileRef.current.contains(event.target as Node)) {
        setProfileOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleToggleTheme = async () => {
    const nextMode = isDark ? "LIGHT" : "DARK";
    await updateSettings({ ...settings, theme_mode: nextMode });
  };

  const handleLogout = async () => {
    await logout();
    setProfileOpen(false);
    router.replace("/login");
  };

  return (
    <>
      <header className="flex items-center justify-between rounded-2xl border border-border bg-surface px-4 py-3 shadow-panel lg:hidden">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <button
            aria-controls={mobileNavId}
            aria-expanded={mobileNavOpen}
            aria-haspopup="dialog"
            aria-label="Navigation öffnen"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-strong text-ink"
            onClick={onOpenMenu}
            type="button"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="min-w-0 overflow-hidden">
            <h1 className="truncate whitespace-nowrap text-2xl font-black leading-none tracking-[-0.02em] text-accent">MeinLager</h1>
          </div>
        </div>
        <div className="ml-3 flex shrink-0 items-center gap-2">
          <button
            aria-label={isDark ? "Auf hellen Modus wechseln" : "Auf dunklen Modus wechseln"}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface-strong text-ink/75"
            disabled={isSaving}
            onClick={() => void handleToggleTheme()}
            type="button"
          >
            {isDark ? <SunMedium className="h-4 w-4" /> : <MoonStar className="h-4 w-4" />}
          </button>
          <Link className="flex items-center gap-2 rounded-full" href="/settings">
            <span className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full bg-accent text-sm font-semibold text-[color:var(--app-accent-contrast)]">
              {profile?.avatar_url ? <img alt="Avatar" className="h-full w-full object-cover" src={getApiUrl(profile.avatar_url)} /> : initials || "ML"}
            </span>
          </Link>
        </div>
      </header>

      <header className="hidden items-center justify-between rounded-2xl border border-border bg-surface px-5 py-4 shadow-panel lg:flex">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <button
            aria-label="Sidebar umschalten"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-strong text-ink transition hover:border-accent/35 hover:text-accent"
            onClick={onToggleSidebar}
            type="button"
          >
            <Menu className={`h-5 w-5 transition ${sidebarCollapsed ? "scale-90" : ""}`} />
          </button>
          <label className="relative block w-full max-w-xl">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/45" />
            <input
              className="w-full rounded-xl border border-border bg-surface-strong px-11 py-3 text-sm text-ink outline-hidden transition focus:border-accent/45 focus:bg-surface"
              placeholder="Suchen oder Befehl eingeben..."
              type="search"
            />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded-lg border border-border bg-surface px-2 py-1 text-[11px] font-semibold text-ink/45">
              ⌘ K
            </span>
          </label>
        </div>

        <div className="ml-6 flex items-center gap-3">
          <button
            aria-label={isDark ? "Auf hellen Modus wechseln" : "Auf dunklen Modus wechseln"}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface-strong text-ink/75 transition hover:border-accent/35 hover:text-accent"
            disabled={isSaving}
            onClick={() => void handleToggleTheme()}
            type="button"
          >
            {isDark ? <SunMedium className="h-4 w-4" /> : <MoonStar className="h-4 w-4" />}
          </button>
          <button
            aria-label="Benachrichtigungen"
            className="relative inline-flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface-strong text-ink/75 transition hover:border-accent/35 hover:text-accent"
            type="button"
          >
            <Bell className="h-4 w-4" />
          </button>

          <div className="relative" ref={profileRef}>
            <button
              aria-expanded={profileOpen}
              aria-haspopup="menu"
              className="flex items-center gap-3 rounded-full pl-2 pr-2 transition hover:bg-surface-strong"
              onClick={() => setProfileOpen((current) => !current)}
              type="button"
            >
              <span className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full bg-accent text-sm font-semibold text-[color:var(--app-accent-contrast)]">
                {profile?.avatar_url ? <img alt="Avatar" className="h-full w-full object-cover" src={getApiUrl(profile.avatar_url)} /> : initials || "ML"}
              </span>
              <span className="text-sm font-semibold text-ink">{username}</span>
              <ChevronDown className={`h-4 w-4 text-ink/60 transition ${profileOpen ? "rotate-180" : ""}`} />
            </button>

            {profileOpen ? (
              <div className="absolute right-0 top-[calc(100%+0.75rem)] z-40 w-72 rounded-2xl border border-border bg-surface p-4 shadow-panel">
                <div className="border-b border-border pb-4">
                  <p className="text-base font-semibold text-ink">{username}</p>
                  <p className="mt-1 text-sm text-ink/58">{profileMeta}</p>
                </div>
                <div className="space-y-1 py-4">
                  <Link
                    className="flex items-center gap-3 rounded-xl bg-surface-strong px-4 py-3 text-sm font-medium text-ink transition hover:border-accent/25"
                    href="/settings"
                    onClick={() => setProfileOpen(false)}
                  >
                    <Settings className="h-4 w-4" />
                    Einstellungen
                  </Link>
                </div>
                <div className="border-t border-border pt-4">
                  <button
                    className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-ink/82 transition hover:bg-surface-strong"
                    onClick={() => void handleLogout()}
                    type="button"
                  >
                    <LogOut className="h-4 w-4" />
                    Abmelden
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </header>
    </>
  );
}
