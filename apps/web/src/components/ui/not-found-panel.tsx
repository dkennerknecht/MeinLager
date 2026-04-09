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
