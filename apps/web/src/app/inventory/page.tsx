"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ClipboardList, Eye, FolderCheck } from "lucide-react";

import { InventorySessionForm } from "@/components/inventory/inventory-session-form";
import { DataRow } from "@/components/ui/data-row";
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
        subtitle="Sessions"
        description="Draft, Review und Finalize über session-basierte Inventuren."
        meta={[`${data?.length ?? 0} Sessions`, `${statusCounts.FINALIZED ?? 0} finalisiert`]}
      />
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard icon={ClipboardList} label="Alle Sessions" tone="accent" value={data?.length ?? 0} />
        <StatCard icon={Eye} label="Review" tone={(statusCounts.REVIEW ?? 0) > 0 ? "warning" : "default"} value={statusCounts.REVIEW ?? 0} />
        <StatCard icon={FolderCheck} label="Finalized" value={statusCounts.FINALIZED ?? 0} />
      </div>
      <div className="grid gap-4 xl:grid-cols-[0.95fr_1.05fr]">
        <SectionCard description="Neue Session direkt anlegen und anschließend Rows hinzufügen." icon={ClipboardList} title="Neue Inventur">
          <InventorySessionForm onSubmit={(values) => mutation.mutate(values)} />
          {errorMessage ? <p className="text-sm text-red-600">{errorMessage}</p> : null}
        </SectionCard>
        <SectionCard description="Sessions als kompakte Karten mit Status und Row-Anzahl." icon={Eye} title="Session-Board">
          {!data?.length ? (
            <EmptyState title="Keine Inventur-Sessions" description="Lege eine neue Session an und füge Rows hinzu." />
          ) : (
            <div className="space-y-3">
              {data.map((session) => (
                <DataRow
                  action={
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusPill tone={session.status === "FINALIZED" ? "success" : session.status === "REVIEW" ? "warning" : "accent"}>
                        {session.status}
                      </StatusPill>
                      <Link className="rounded-full border border-border px-3 py-1 text-sm" href={`/inventory/${session.id}`}>
                        Öffnen
                      </Link>
                    </div>
                  }
                  description={`${session.rows.length} Rows · Scope ${session.scope_type || "ALL"}`}
                  key={session.id}
                  meta={`${session.rows.filter((row) => row.status === "COUNTED" || row.status === "REVIEWED").length} geprüft`}
                  title={session.name}
                />
              ))}
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
