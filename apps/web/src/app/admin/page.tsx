import Link from "next/link";
import { Archive, BookMarked, BrainCog, ChevronRight, Layers3, Rows3, Settings2, UserCog, Warehouse } from "lucide-react";

import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";

const adminViews = [
  {
    href: "/admin/technical-fields",
    title: "Attribut-Sets",
    description: "Attribut-Sets, Kategorien, Typen und Zuweisungen zentral pflegen.",
    icon: Layers3
  },
  {
    href: "/admin/storage",
    title: "Lagerstruktur",
    description: "Lagerorte, Regale, Schubladen und Fächer zentral anlegen und pflegen.",
    icon: Warehouse
  },
  {
    href: "/admin/users",
    title: "Benutzer",
    description: "Lokale Benutzer, Rollen und Passwortwechsel zentral verwalten.",
    icon: UserCog
  },
  {
    href: "/admin/backups",
    title: "Backup & Restore",
    description: "Server-Backups erstellen, herunterladen und Restore-Läufe ausführen.",
    icon: Archive
  },
  {
    href: "/admin/ai-training",
    title: "Count-ML Training",
    description: "Bilddatensatz erfassen, Training starten und Quality-Gates inklusive Verlauf überwachen.",
    icon: BrainCog
  },
  {
    href: "/admin/custom-fields",
    title: "Freie Felder",
    description: "Zusatzfelder für Reservierungen und Inventurzeilen definieren.",
    icon: Rows3
  },
  {
    href: "/admin/catalogs",
    title: "Kataloge",
    description: "Normalisierte Werte, Vorschläge und Zusammenführungen für Auswahlfelder verwalten.",
    icon: BookMarked
  }
];

export default function AdminOverviewPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Admin"
        subtitle="Konfiguration"
        description="Zentrale Ansichten für Benutzer, Backup/Restore, Count-ML-Training, Attribut-Sets, Lagerstruktur, freie Felder und Kataloge."
        meta={["7 Bereiche"]}
      />
      <div className="grid gap-4 xl:grid-cols-6">
        {adminViews.map(({ href, title, description, icon: Icon }) => (
          <SectionCard description={description} icon={Icon} key={href} title={title}>
            <div className="space-y-4">
              <Link className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-strong px-4 py-2 text-sm font-medium text-ink transition hover:border-accent/25 hover:text-accent" href={href}>
                Öffnen
                <ChevronRight className="h-4 w-4" />
              </Link>
            </div>
          </SectionCard>
        ))}
      </div>
      <SectionCard description="Attribut-Sets haben eine eigene Ansicht innerhalb des Admin-Bereichs." icon={Settings2} title="Admin-Struktur">
        <p className="text-sm leading-6 text-ink/64">
          Nutze die Admin-Navigation oben, um direkt zwischen Benutzerverwaltung, Attribut-Sets, freien Feldern und Katalogen zu wechseln.
        </p>
      </SectionCard>
    </div>
  );
}
