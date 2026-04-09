"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ClipboardList, Eye, FolderCheck } from "lucide-react";

import { InventorySessionForm } from "@/components/inventory/inventory-session-form";
import { DataRow } from "@/components/ui/data-row";
import { AnchoredErrorNotice } from "@/components/ui/anchored-error-notice";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatCard } from "@/components/ui/stat-card";
import { StatusPill } from "@/components/ui/status-pill";
import { createInventorySession } from "@/features/inventory/api";
import { useInventorySessions } from "@/features/inventory/hooks";

export default function InventoryPage() {
  const queryClient = useQueryClient();
  const { data } = useInventorySessions();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const mutation = useMutation({
    mutationFn: createInventorySession,
    onSuccess: async () => {
      setErrorMessage(null);
      await queryClient.invalidateQueries({ queryKey: ["inventory-sessions"] });
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  const statusCounts = useMemo(() => {
    return (data ?? []).reduce<Record<string, number>>((accumulator, session) => {
      accumulator[session.status] = (accumulator[session.status] ?? 0) + 1;
      return accumulator;
    }, {});
  }, [data]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventur"
        subtitle="Zählungen"
        description="Entwürfe, Prüfung und Finalisierung für session-basierte Inventuren."
        meta={[`${data?.length ?? 0} Inventuren`, `${statusCounts.FINALIZED ?? 0} finalisiert`]}
      />
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard icon={ClipboardList} label="Alle Inventuren" tone="accent" value={data?.length ?? 0} />
        <StatCard icon={Eye} label="In Prüfung" tone={(statusCounts.REVIEW ?? 0) > 0 ? "warning" : "default"} value={statusCounts.REVIEW ?? 0} />
        <StatCard icon={FolderCheck} label="Finalisiert" value={statusCounts.FINALIZED ?? 0} />
      </div>
      <div className="grid gap-4 xl:grid-cols-[0.95fr_1.05fr]">
        <SectionCard description="Neue Inventur direkt anlegen und anschließend Zeilen hinzufügen." icon={ClipboardList} title="Neue Inventur">
          <InventorySessionForm onSubmit={(values) => mutation.mutate(values)} />
        </SectionCard>
        <SectionCard description="Inventuren als kompakte Karten mit Status und Zeilenanzahl." icon={Eye} title="Inventur-Board">
          {!data?.length ? (
            <EmptyState title="Keine Inventuren" description="Lege eine neue Inventur an und füge Zeilen hinzu." />
          ) : (
            <div className="space-y-3">
              {data.map((session) => (
                <Link
                  className="block rounded-xl transition hover:ring-2 hover:ring-accent/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  href={`/inventory/${session.id}`}
                  key={session.id}
                >
                  <DataRow
                    action={
                      <StatusPill tone={session.status === "FINALIZED" ? "success" : session.status === "REVIEW" ? "warning" : "accent"}>
                        {session.status}
                      </StatusPill>
                    }
                    description={`${session.rows.length} Zeilen · Umfang ${session.scope_type || "ALL"}`}
                    interactive
                    meta={`${session.rows.filter((row) => row.status === "COUNTED" || row.status === "REVIEWED").length} geprüft`}
                    title={session.name}
                  />
                </Link>
              ))}
            </div>
          )}
        </SectionCard>
      </div>
      <AnchoredErrorNotice message={errorMessage} />
    </div>
  );
}
