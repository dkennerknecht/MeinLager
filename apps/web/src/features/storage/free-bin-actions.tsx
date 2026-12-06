"use client";

import Link from "next/link";
import { Camera } from "lucide-react";

import { useSession } from "@/components/ui/session-provider";
import { captureHref, type CaptureTarget } from "@/features/capture/api";
import { canCreateItems } from "@/lib/roles";

export function FreeBinActions({ kind, id, bins, items }: {
  kind: CaptureTarget["kind"];
  id: string;
  bins?: ReadonlyArray<{ id: string; code?: string | null }>;
  items?: ReadonlyArray<{ bin_id?: string | null }>;
}) {
  const { session } = useSession();
  if (!bins?.length || !canCreateItems(session)) return null;

  const occupied = new Set(items?.map((item) => item.bin_id));
  const free = bins.filter((bin) => !occupied.has(bin.id));
  if (!free.length) return null;

  return (
    <section aria-label="Freie Fächer" className="space-y-2 rounded-xl border border-border bg-surface-strong p-4">
      <h3 className="text-sm font-semibold">Freie Fächer</h3>
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {free.map((bin) => (
          <li key={bin.id}>
            <Link
              className="ui-button inline-flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold"
              href={captureHref(kind, id, bin.id)}
              prefetch={false}
            >
              <Camera aria-hidden="true" className="shrink-0" size={18} />
              {bin.code ? `Artikel für Fach ${bin.code} erfassen` : "Artikel für freies Fach erfassen"}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
