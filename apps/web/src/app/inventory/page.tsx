"use client";

import Link from "next/link";
import { useState } from "react";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { InventorySessionForm } from "@/components/inventory/inventory-session-form";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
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

  return (
    <div className="space-y-6">
      <PageHeader title="Inventur" description="Draft, Review und Finalize ueber session-basierte Inventuren." />
      <InventorySessionForm onSubmit={(values) => mutation.mutate(values)} />
      {errorMessage ? <p className="text-sm text-red-600">{errorMessage}</p> : null}
      {!data?.length ? <EmptyState title="Keine Inventur-Sessions" description="Lege eine neue Session an und fuege Rows hinzu." /> : null}
      <div className="grid gap-4 md:grid-cols-2">
        {data?.map((session) => (
          <Link className="rounded-3xl border border-border bg-white/90 p-5 shadow-panel" href={`/inventory/${session.id}`} key={session.id}>
            <h2 className="text-xl font-semibold">{session.name}</h2>
            <p className="text-sm text-ink/70">{session.status}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
