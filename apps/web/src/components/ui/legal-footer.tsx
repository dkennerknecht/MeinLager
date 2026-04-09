import Link from "next/link";

export function LegalFooter() {
  return (
    <footer className="px-4 pb-6 md:px-5">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 text-sm text-ink/58">
        <p>MeinLager</p>
        <div className="flex flex-wrap items-center gap-4">
          <Link className="font-medium text-accent-strong transition hover:text-accent" href="/impressum">
            Impressum
          </Link>
          <Link className="font-medium text-accent-strong transition hover:text-accent" href="/datenschutz">
            Datenschutz
          </Link>
        </div>
      </div>
    </footer>
  );
}
