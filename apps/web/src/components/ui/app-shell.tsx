"use client";

import { ReactNode, useCallback, useEffect, useState } from "react";

import { AppSidebar } from "@/components/ui/app-sidebar";
import { useI18n } from "@/components/ui/i18n-provider";
import { Sheet } from "@/components/ui/sheet";
import { TopNav } from "@/components/ui/top-nav";

const SIDEBAR_COLLAPSED_STORAGE_KEY = "meinlager.sidebar-collapsed";
const MOBILE_NAV_ID = "mobile-navigation";

export function AppShell({ children }: { children: ReactNode }) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const closeMobileNav = useCallback(() => setMobileNavOpen(false), []);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const { t } = useI18n();

  useEffect(() => {
    const storedValue = window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY);
    if (storedValue === "true") {
      setSidebarCollapsed(true);
    }
  }, []);

  useEffect(() => {
    window.localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, sidebarCollapsed ? "true" : "false");
  }, [sidebarCollapsed]);

  return (
    <div className="min-h-screen px-4 py-4 md:px-5 md:py-5">
      <div
        className={`mx-auto grid min-h-[calc(100vh-2rem)] max-w-[1600px] gap-5 ${
          sidebarCollapsed ? "lg:grid-cols-[96px_minmax(0,1fr)]" : "lg:grid-cols-[280px_minmax(0,1fr)]"
        }`}
      >
        <div className="hidden lg:block">
          <AppSidebar collapsed={sidebarCollapsed} />
        </div>
        <div className="min-w-0 space-y-5">
          <TopNav
            mobileNavId={MOBILE_NAV_ID}
            mobileNavOpen={mobileNavOpen}
            onOpenMenu={() => setMobileNavOpen(true)}
            onToggleSidebar={() => setSidebarCollapsed((current) => !current)}
            sidebarCollapsed={sidebarCollapsed}
          />
          <div className="min-w-0 rounded-[26px] border border-border bg-surface p-4 shadow-panel md:p-6">
            <main className="mx-auto flex min-h-full w-full max-w-7xl flex-col gap-8">{children}</main>
          </div>
        </div>
      </div>
      <Sheet id={MOBILE_NAV_ID} onClose={closeMobileNav} open={mobileNavOpen} title={t("shell.navigation")}>
        <AppSidebar className="border-0 bg-transparent p-0 shadow-none" onNavigate={closeMobileNav} />
      </Sheet>
    </div>
  );
}
