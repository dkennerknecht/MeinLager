"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const COOKIE_NOTICE_STORAGE_KEY = "meinlager.cookie-notice-dismissed";

export function CookieNotice() {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const dismissed = window.localStorage.getItem(COOKIE_NOTICE_STORAGE_KEY);
    if (dismissed !== "true") {
      setIsVisible(true);
    }
  }, []);

  if (!isVisible) {
    return null;
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-50 px-4 pb-4">
      <div className="mx-auto max-w-5xl rounded-2xl border border-border bg-surface px-5 py-4 shadow-panel">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="space-y-2">
            <p className="text-sm font-semibold text-ink">Hinweis zu Cookies und lokalem Speicher</p>
            <p className="max-w-3xl text-sm leading-6 text-ink/70">
              MeinLager verwendet ein technisch notwendiges Session-Cookie für die Anmeldung sowie lokalen Speicher für
              Sprache, Theme und Seitenleistenstatus. Mehr dazu in{" "}
              <Link className="font-medium text-accent-strong hover:text-accent" href="/datenschutz">
                Datenschutz
              </Link>{" "}
              und{" "}
              <Link className="font-medium text-accent-strong hover:text-accent" href="/impressum">
                Impressum
              </Link>
              .
            </p>
          </div>
          <button
            className="rounded-lg bg-accent px-4 py-2.5 text-sm font-medium text-[color:var(--app-accent-contrast)]"
            onClick={() => {
              window.localStorage.setItem(COOKIE_NOTICE_STORAGE_KEY, "true");
              setIsVisible(false);
            }}
            type="button"
          >
            Verstanden
          </button>
        </div>
      </div>
    </div>
  );
}
