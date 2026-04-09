export default function DatenschutzPage() {
  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-accent">Rechtliches</p>
        <h1 className="text-3xl font-semibold text-ink">Datenschutz</h1>
      </div>

      <section className="space-y-3 rounded-2xl border border-border bg-surface px-5 py-5 shadow-panel">
        <h2 className="text-lg font-semibold text-ink">1. Verantwortlicher</h2>
        <div className="space-y-1 text-sm leading-6 text-ink/72">
          <p>[Name / Firma]</p>
          <p>[Straße und Hausnummer]</p>
          <p>[PLZ Ort]</p>
          <p>E-Mail: [E-Mail-Adresse]</p>
          <p>Telefon: [Telefonnummer]</p>
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-border bg-surface px-5 py-5 shadow-panel">
        <h2 className="text-lg font-semibold text-ink">2. Verarbeitete Daten</h2>
        <div className="space-y-2 text-sm leading-6 text-ink/72">
          <p>Bei der Nutzung von MeinLager können insbesondere folgende Daten verarbeitet werden:</p>
          <p>- Login- und Sitzungsdaten</p>
          <p>- Stammdaten zu Artikeln, Lagerorten und Inventuren</p>
          <p>- hochgeladene Dateien und Bilder</p>
          <p>- technisch erforderliche Protokoll- und Fehlerdaten</p>
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-border bg-surface px-5 py-5 shadow-panel">
        <h2 className="text-lg font-semibold text-ink">3. Zwecke und Rechtsgrundlagen</h2>
        <div className="space-y-2 text-sm leading-6 text-ink/72">
          <p>Die Verarbeitung erfolgt zur Bereitstellung und Absicherung der Anwendung sowie zur Durchführung der Lagerverwaltung.</p>
          <p>Rechtsgrundlagen sind insbesondere Art. 6 Abs. 1 lit. b DSGVO, Art. 6 Abs. 1 lit. c DSGVO und Art. 6 Abs. 1 lit. f DSGVO.</p>
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-border bg-surface px-5 py-5 shadow-panel">
        <h2 className="text-lg font-semibold text-ink">4. Cookies und lokaler Speicher</h2>
        <div className="space-y-2 text-sm leading-6 text-ink/72">
          <p>MeinLager verwendet ein technisch notwendiges Session-Cookie mit dem Namen <span className="font-medium text-ink">meinlager_session</span>.</p>
          <p>Dieses Cookie dient ausschließlich der Anmeldung und Aufrechterhaltung der Sitzung.</p>
          <p>Zusätzlich nutzt die Anwendung lokalen Speicher des Browsers für Spracheinstellungen, Theme-Einstellungen und den Zustand der Seitenleiste.</p>
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-border bg-surface px-5 py-5 shadow-panel">
        <h2 className="text-lg font-semibold text-ink">5. Empfänger</h2>
        <p className="text-sm leading-6 text-ink/72">[Hosting-Anbieter / Auftragsverarbeiter / interne Empfänger ergänzen]</p>
      </section>

      <section className="space-y-3 rounded-2xl border border-border bg-surface px-5 py-5 shadow-panel">
        <h2 className="text-lg font-semibold text-ink">6. Speicherdauer</h2>
        <p className="text-sm leading-6 text-ink/72">[Konkrete Aufbewahrungs- und Löschfristen ergänzen]</p>
      </section>

      <section className="space-y-3 rounded-2xl border border-border bg-surface px-5 py-5 shadow-panel">
        <h2 className="text-lg font-semibold text-ink">7. Betroffenenrechte</h2>
        <p className="text-sm leading-6 text-ink/72">
          Betroffene Personen haben nach Maßgabe der DSGVO insbesondere das Recht auf Auskunft, Berichtigung, Löschung,
          Einschränkung der Verarbeitung, Datenübertragbarkeit sowie Widerspruch.
        </p>
      </section>

      <section className="space-y-3 rounded-2xl border border-border bg-surface px-5 py-5 shadow-panel">
        <h2 className="text-lg font-semibold text-ink">8. Beschwerderecht</h2>
        <p className="text-sm leading-6 text-ink/72">Es besteht ein Beschwerderecht bei einer zuständigen Datenschutz-Aufsichtsbehörde.</p>
      </section>
    </div>
  );
}
