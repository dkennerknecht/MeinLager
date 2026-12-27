"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Minus, Plus } from "lucide-react";

import { isAdmin } from "@/lib/roles";
import { useSession } from "@/components/ui/session-provider";
import { adjustDrawerBinCount } from "./api";

export function DrawerBinCountEditor({ drawerId, count }: { drawerId: string; count: number }) {
  const { session } = useSession();
  const queryClient = useQueryClient();
  const [edit, setEdit] = useState<string>();
  const value = edit ?? String(count);
  const target = Number(value);
  const valid = value.trim() !== "" && Number.isSafeInteger(target) && target >= 0;
  const refresh = () => Promise.all(
    [["drawer", drawerId], ["shelf"], ["storage-location"], ["storage-overview"], ["admin-storage-overview"], ["items"]]
      .map((queryKey) => queryClient.invalidateQueries({ queryKey }))
  );
  const adjust = useMutation({
    mutationFn: () => adjustDrawerBinCount(drawerId, { target_count: target, code_prefix: "", expected_count: count }),
    onSuccess: async () => {
      await refresh();
      setEdit(undefined);
    },
    onError: refresh,
  });

  if (!isAdmin(session)) return null;

  function change(next: string) {
    adjust.reset();
    setEdit(next);
  }

  const stepClass = "inline-flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-surface text-ink disabled:opacity-50";

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-[7rem] flex-1 space-y-1">
          <span className="block text-xs font-medium text-ink/75">Fachanzahl</span>
          <input
            className="h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm text-ink"
            disabled={adjust.isPending}
            inputMode="numeric"
            min="0"
            onChange={(event) => change(event.target.value)}
            type="number"
            value={value}
          />
        </label>
        <button aria-label="Fachanzahl reduzieren" className={stepClass} disabled={adjust.isPending || !valid || target === 0} onClick={() => change(String(target - 1))} type="button">
          <Minus aria-hidden="true" size={16} />
        </button>
        <button aria-label="Fachanzahl erhöhen" className={stepClass} disabled={adjust.isPending || !valid} onClick={() => change(String(target + 1))} type="button">
          <Plus aria-hidden="true" size={16} />
        </button>
        <button
          className="ui-button min-h-11 rounded-xl px-4 py-2 text-sm font-medium disabled:opacity-50"
          disabled={adjust.isPending || !valid || target === count}
          onClick={() => adjust.mutate()}
          type="button"
        >
          Anwenden
        </button>
      </div>
      <p className="text-xs text-ink/70">Aktuell: {count}. Belegte Fächer können nicht entfernt werden.</p>
      {adjust.isError ? <p className="text-sm text-danger" role="alert">{adjust.error.message}</p> : null}
      {adjust.isSuccess ? <p className="text-sm text-success" role="status">Fachanzahl gespeichert: {adjust.data.count}.</p> : null}
    </div>
  );
}
