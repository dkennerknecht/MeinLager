import "./globals.css";

import { ReactNode, Suspense } from "react";
import type { Metadata } from "next";

import { AppFrame } from "@/components/ui/app-frame";
import { CookieNotice } from "@/components/ui/cookie-notice";
import { I18nProvider } from "@/components/ui/i18n-provider";
import { LegalFooter } from "@/components/ui/legal-footer";
import { QueryProvider } from "@/components/ui/query-provider";

export const metadata: Metadata = {
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon-32x32.png", type: "image/png", sizes: "32x32" },
      { url: "/favicon-16x16.png", type: "image/png", sizes: "16x16" },
      { url: "/android-chrome-192x192.png", type: "image/png", sizes: "192x192" }
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
    shortcut: ["/favicon.ico"]
  },
  manifest: "/site.webmanifest"
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="de" suppressHydrationWarning>
      <body className="min-h-screen">
        <QueryProvider>
          <I18nProvider>
            <Suspense fallback={<div className="flex min-h-screen items-center justify-center text-sm text-ink/70">MeinLager lädt…</div>}>
              <div className="min-h-screen pb-24">
                <AppFrame>{children}</AppFrame>
                <LegalFooter />
                <CookieNotice />
              </div>
            </Suspense>
          </I18nProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
