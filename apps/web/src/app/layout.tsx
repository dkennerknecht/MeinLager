import "./globals.css";

import { ReactNode } from "react";

import { QueryProvider } from "@/components/ui/query-provider";

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="de">
      <body className="min-h-screen">
        <QueryProvider>
          <main className="mx-auto flex min-h-screen max-w-6xl flex-col gap-8 px-4 py-8 md:px-8">{children}</main>
        </QueryProvider>
      </body>
    </html>
  );
}
