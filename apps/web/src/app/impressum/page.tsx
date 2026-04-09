export default function ImpressumPage() {
  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-accent">Rechtliches</p>
        <h1 className="text-3xl font-semibold text-ink">Impressum</h1>
      </div>

      <section className="space-y-3 rounded-2xl border border-border bg-surface px-5 py-5 shadow-panel">
        <h2 className="text-lg font-semibold text-ink">Angaben gemäß § 5 DDG</h2>
        <div className="space-y-1 text-sm leading-6 text-ink/72">
          <p>[Name / Firma]</p>
          <p>[Straße und Hausnummer]</p>
          <p>[PLZ Ort]</p>
          <p>[Land]</p>
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-border bg-surface px-5 py-5 shadow-panel">
        <h2 className="text-lg font-semibold text-ink">Vertreten durch</h2>
        <p className="text-sm leading-6 text-ink/72">[Vorname Nachname / Geschäftsführung / Vertretungsberechtigte Person]</p>
      </section>

      <section className="space-y-3 rounded-2xl border border-border bg-surface px-5 py-5 shadow-panel">
        <h2 className="text-lg font-semibold text-ink">Kontakt</h2>
        <div className="space-y-1 text-sm leading-6 text-ink/72">
          <p>Telefon: [Telefonnummer]</p>
          <p>E-Mail: [E-Mail-Adresse]</p>
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-border bg-surface px-5 py-5 shadow-panel">
        <h2 className="text-lg font-semibold text-ink">Registereintrag</h2>
        <div className="space-y-1 text-sm leading-6 text-ink/72">
          <p>Registergericht: [Registergericht]</p>
          <p>Registernummer: [Registernummer]</p>
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-border bg-surface px-5 py-5 shadow-panel">
        <h2 className="text-lg font-semibold text-ink">Umsatzsteuer</h2>
        <p className="text-sm leading-6 text-ink/72">Umsatzsteuer-Identifikationsnummer gemäß § 27a UStG: [USt-IdNr.]</p>
      </section>

      <section className="space-y-3 rounded-2xl border border-border bg-surface px-5 py-5 shadow-panel">
        <h2 className="text-lg font-semibold text-ink">Redaktionell verantwortlich</h2>
        <p className="text-sm leading-6 text-ink/72">[Vorname Nachname, Anschrift falls abweichend]</p>
      </section>
    </div>
  );
}
