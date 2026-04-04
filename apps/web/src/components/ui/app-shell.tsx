"use client";

import { ReactNode, useState } from "react";

import { AppSidebar } from "@/components/ui/app-sidebar";
import { Sheet } from "@/components/ui/sheet";
import { TopNav } from "@/components/ui/top-nav";

export function AppShell({ children }: { children: ReactNode }) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  return (
    <div className="min-h-screen px-4 py-4 md:px-6 md:py-6">
      <TopNav onOpenMenu={() => setMobileNavOpen(true)} />
      <div className="mx-auto grid min-h-[calc(100vh-2rem)] max-w-[1520px] gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="hidden lg:block">
          <AppSidebar />
        </div>
        <div className="min-w-0 rounded-[34px] border border-border/70 bg-white/50 p-4 shadow-panel backdrop-blur md:p-6">
          <main className="mx-auto flex min-h-full w-full max-w-6xl flex-col gap-8">{children}</main>
        </div>
      </div>
      <Sheet onClose={() => setMobileNavOpen(false)} open={mobileNavOpen} title="Navigation">
        <AppSidebar className="border-0 bg-transparent p-0 shadow-none" onNavigate={() => setMobileNavOpen(false)} />
      </Sheet>
    </div>
  );
}
