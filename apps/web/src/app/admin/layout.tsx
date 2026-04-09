"use client";

import { ReactNode } from "react";

import { SectionCard } from "@/components/ui/section-card";
import { AdminNav } from "@/components/ui/admin-nav";
import { useSession } from "@/components/ui/session-provider";
import { isAdmin } from "@/lib/roles";

export default function AdminLayout({ children }: { children: ReactNode }) {
  const { session } = useSession();

  if (!isAdmin(session)) {
    return (
      <SectionCard title="Kein Zugriff">
        <p className="text-sm leading-6 text-ink/64">Der Admin-Bereich ist nur für Benutzer mit der Rolle Administrator verfügbar.</p>
      </SectionCard>
    );
  }

  return (
    <div className="space-y-6">
      <AdminNav />
      {children}
    </div>
  );
}
