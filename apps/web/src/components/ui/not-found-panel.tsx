"use client";

import Link from "next/link";
import { Ghost } from "lucide-react";

import { Card } from "@/components/ui/card";
import { useI18n } from "@/components/ui/i18n-provider";

type MissingResourceKind = "route" | "item" | "inventory" | "location" | "shelf" | "drawer";

type NotFoundCopy = {
  eyebrow: string;
  missingIdLabel: string;
  secondaryActionLabel: string;
  kinds: Record<MissingResourceKind, { title: string; description: string; primaryHref: string; primaryActionLabel: string }>;
};

function NotFoundCaricature({ kind }: { kind: MissingResourceKind }) {
  if (kind === "item") {
    return (
      <svg aria-hidden="true" className="h-36 w-full text-ink/70" viewBox="0 0 360 160">
        <rect fill="currentColor" height="10" opacity="0.22" rx="5" width="320" x="20" y="136" />
        <rect fill="currentColor" height="58" opacity="0.25" rx="12" width="86" x="38" y="48" />
        <circle cx="66" cy="74" fill="currentColor" opacity="0.7" r="6" />
        <circle cx="96" cy="74" fill="currentColor" opacity="0.7" r="6" />
        <path d="M61 91C67 98 95 98 101 91" fill="none" opacity="0.7" stroke="currentColor" strokeLinecap="round" strokeWidth="4" />
        <path d="M133 58l34-14" fill="none" opacity="0.6" stroke="currentColor" strokeLinecap="round" strokeWidth="5" />
        <path d="M136 87l31 8" fill="none" opacity="0.6" stroke="currentColor" strokeLinecap="round" strokeWidth="5" />
        <path d="M192 98h100" fill="none" opacity="0.35" stroke="currentColor" strokeDasharray="8 8" strokeLinecap="round" strokeWidth="4" />
        <path d="M270 74h44" fill="none" opacity="0.5" stroke="currentColor" strokeLinecap="round" strokeWidth="5" />
        <circle cx="319" cy="73" fill="currentColor" opacity="0.55" r="8" />
      </svg>
    );
  }

  if (kind === "inventory") {
    return (
      <svg aria-hidden="true" className="h-36 w-full text-ink/70" viewBox="0 0 360 160">
        <rect fill="currentColor" height="110" opacity="0.22" rx="14" width="96" x="40" y="24" />
        <rect fill="currentColor" height="16" opacity="0.34" rx="8" width="42" x="67" y="14" />
        <rect fill="currentColor" height="6" opacity="0.55" rx="3" width="56" x="60" y="54" />
        <rect fill="currentColor" height="6" opacity="0.55" rx="3" width="46" x="60" y="70" />
        <rect fill="currentColor" height="6" opacity="0.55" rx="3" width="52" x="60" y="86" />
        <circle cx="248" cy="84" fill="currentColor" opacity="0.2" r="42" />
        <path d="M238 70c0-8 6-12 13-12 7 0 13 4 13 11 0 8-6 10-9 13-2 2-2 4-2 7" fill="none" opacity="0.75" stroke="currentColor" strokeLinecap="round" strokeWidth="6" />
        <circle cx="250" cy="102" fill="currentColor" opacity="0.75" r="4.5" />
      </svg>
    );
  }

  if (kind === "location" || kind === "shelf" || kind === "drawer") {
    return (
      <svg aria-hidden="true" className="h-36 w-full text-ink/70" viewBox="0 0 360 160">
        <rect fill="currentColor" height="98" opacity="0.2" rx="12" width="248" x="34" y="28" />
        <line opacity="0.32" stroke="currentColor" strokeWidth="4" x1="34" x2="282" y1="60" y2="60" />
        <line opacity="0.32" stroke="currentColor" strokeWidth="4" x1="34" x2="282" y1="92" y2="92" />
        <line opacity="0.32" stroke="currentColor" strokeWidth="4" x1="118" x2="118" y1="28" y2="126" />
        <line opacity="0.32" stroke="currentColor" strokeWidth="4" x1="198" x2="198" y1="28" y2="126" />
        <rect fill="currentColor" height="26" opacity="0.12" rx="6" width="74" x="120" y="62" />
        <path d="M141 75h30" fill="none" opacity="0.64" stroke="currentColor" strokeLinecap="round" strokeWidth="5" />
        <circle cx="252" cy="36" fill="currentColor" opacity="0.72" r="8" />
        <path d="M247 31l10 10M257 31l-10 10" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="3" />
      </svg>
    );
  }

  return (
    <svg aria-hidden="true" className="h-36 w-full text-ink/70" viewBox="0 0 360 160">
      <path
        d="M67 120c0-28 20-49 45-49 12 0 18-9 18-19 0-15 11-26 26-26s27 12 27 27c0 5-2 10-4 13 6-2 12-3 18-3 30 0 54 24 54 53"
        fill="currentColor"
        opacity="0.2"
      />
      <circle cx="133" cy="93" fill="currentColor" opacity="0.7" r="6" />
      <circle cx="161" cy="93" fill="currentColor" opacity="0.7" r="6" />
      <path d="M130 109c6 7 27 7 33 0" fill="none" opacity="0.7" stroke="currentColor" strokeLinecap="round" strokeWidth="4" />
      <path d="M232 46l38-16" fill="none" opacity="0.55" stroke="currentColor" strokeLinecap="round" strokeWidth="5" />
      <path d="M229 68l41-2" fill="none" opacity="0.55" stroke="currentColor" strokeLinecap="round" strokeWidth="5" />
      <path d="M229 89l38 13" fill="none" opacity="0.55" stroke="currentColor" strokeLinecap="round" strokeWidth="5" />
    </svg>
  );
}

const copyByLocale: Record<"de" | "en", NotFoundCopy> = {
  de: {
    eyebrow: "Nicht gefunden",
    missingIdLabel: "Gesuchte ID",
    secondaryActionLabel: "Zu den Artikeln",
    kinds: {
      route: {
        title: "404: Diese URL ist auf Tauchstation.",
        description: "Der Lagerkobold hat die Seite wahrscheinlich in eine Schublade ohne Label sortiert.",
        primaryHref: "/",
        primaryActionLabel: "Zum Dashboard"
      },
      item: {
        title: "Artikel nicht gefunden",
        description: "Dieser Artikel hat sich heimlich selbst umgelagert und ist hier nicht mehr auffindbar.",
        primaryHref: "/items",
        primaryActionLabel: "Zur Artikelliste"
      },
      inventory: {
        title: "Inventur nicht gefunden",
        description: "Die Session wurde wohl schon finalisiert und ist im Paralleluniversum gelandet.",
        primaryHref: "/inventory",
        primaryActionLabel: "Zur Inventur"
      },
      location: {
        title: "Lagerort nicht gefunden",
        description: "Der Lagerort ist im Plan eingezeichnet, aber in dieser Realität nicht vorhanden.",
        primaryHref: "/storage",
        primaryActionLabel: "Zum Lager"
      },
      shelf: {
        title: "Regal nicht gefunden",
        description: "Das Regal wurde vermutlich vom Lagergeist auf Mindestbestand gesetzt: 0.",
        primaryHref: "/storage",
        primaryActionLabel: "Zum Lager"
      },
      drawer: {
        title: "Schublade nicht gefunden",
        description: "Diese Schublade hat sich erfolgreich vor der Inventur versteckt.",
        primaryHref: "/storage",
        primaryActionLabel: "Zum Lager"
      }
    }
  },
  en: {
    eyebrow: "Not found",
    missingIdLabel: "Requested ID",
    secondaryActionLabel: "Go to items",
    kinds: {
      route: {
        title: "404: This URL is on a coffee break.",
        description: "A warehouse gremlin probably filed this page into a drawer with no label.",
        primaryHref: "/",
        primaryActionLabel: "Go to dashboard"
      },
      item: {
        title: "Item not found",
        description: "This item quietly relocated itself and is no longer in this slot.",
        primaryHref: "/items",
        primaryActionLabel: "Go to item list"
      },
      inventory: {
        title: "Inventory session not found",
        description: "This session may have been finalized and teleported to another timeline.",
        primaryHref: "/inventory",
        primaryActionLabel: "Go to inventory"
      },
      location: {
        title: "Location not found",
        description: "The location is on the map, but not in this reality.",
        primaryHref: "/storage",
        primaryActionLabel: "Go to storage"
      },
      shelf: {
        title: "Shelf not found",
        description: "The shelf was probably set to minimum stock: zero.",
        primaryHref: "/storage",
        primaryActionLabel: "Go to storage"
      },
      drawer: {
        title: "Drawer not found",
        description: "This drawer successfully dodged the inventory count.",
        primaryHref: "/storage",
        primaryActionLabel: "Go to storage"
      }
    }
  }
};

export function NotFoundPanel({ kind = "route", missingId }: { kind?: MissingResourceKind; missingId?: string }) {
  const { resolvedLocale } = useI18n();
  const copy = copyByLocale[resolvedLocale];
  const content = copy.kinds[kind];
  const showSecondaryAction = kind === "route";

  return (
    <Card className="mx-auto max-w-2xl border-dashed border-accent/35 bg-surface-strong">
      <div className="space-y-4">
        <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-accent/45 bg-accent-soft/35 text-accent">
          <Ghost className="h-5 w-5" />
        </div>
        <div className="rounded-2xl border border-border/75 bg-surface/80 px-3 py-2">
          <NotFoundCaricature kind={kind} />
        </div>
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-accent">{copy.eyebrow}</p>
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold text-ink">{content.title}</h1>
          <p className="text-sm leading-6 text-ink/68">{content.description}</p>
          {missingId ? (
            <p className="text-xs text-ink/58">
              {copy.missingIdLabel}: <span className="font-mono text-ink/75">{missingId}</span>
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Link className="rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-accent-contrast shadow-sm transition hover:opacity-95" href={content.primaryHref}>
            {content.primaryActionLabel}
          </Link>
          {showSecondaryAction ? (
            <Link className="rounded-xl border border-border px-4 py-2.5 text-sm font-medium text-ink transition hover:border-accent/45 hover:text-accent" href="/items">
              {copy.secondaryActionLabel}
            </Link>
          ) : null}
        </div>
      </div>
    </Card>
  );
}
