"use client";

import { createContext, useContext, type ReactNode } from "react";
import Link from "next/link";
import { Camera } from "lucide-react";

import { useSession } from "@/components/ui/session-provider";
import { canCreateItems } from "@/lib/roles";
import { captureHref, type CaptureTarget } from "./api";

const CaptureOwner = createContext("");

export function useCaptureOwner() {
  return useContext(CaptureOwner);
}

export function CaptureAccess({ children }: { children: ReactNode }) {
  const { session, isLoading } = useSession();
  if (isLoading || !session) return null;
  if (!canCreateItems(session)) return <p>Für die Schnellerfassung brauchst du Schreibrechte.</p>;
  return <CaptureOwner.Provider key={session.user.id} value={session.user.id}>{children}</CaptureOwner.Provider>;
}

export function CaptureStartLink({ kind, id }: { kind: CaptureTarget["kind"]; id: string }) {
  const { session } = useSession();
  if (!canCreateItems(session)) return null;
  return (
    <Link className="ui-button inline-flex min-h-12 items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold" href={captureHref(kind, id)}>
      <Camera aria-hidden="true" size={18} /> Artikel hier erfassen
    </Link>
  );
}
