import {
  Archive,
  Boxes,
  ClipboardList,
  FolderKanban,
  Hammer,
  LayoutGrid,
  Package,
  PackageOpen,
  ScanSearch,
  Shield,
  Warehouse,
  Wrench,
  type LucideIcon
} from "lucide-react";

export const iconRegistry = {
  Archive,
  Boxes,
  ClipboardList,
  FolderKanban,
  Hammer,
  LayoutGrid,
  Package,
  PackageOpen,
  ScanSearch,
  Shield,
  Warehouse,
  Wrench
} satisfies Record<string, LucideIcon>;

export const iconOptions = [
  { name: "Boxes", label: "Kisten", keywords: ["lager", "box", "kiste", "artikel"] },
  { name: "Package", label: "Paket", keywords: ["paket", "teil", "produkt"] },
  { name: "PackageOpen", label: "Offenes Paket", keywords: ["offen", "paket", "wareneingang"] },
  { name: "Warehouse", label: "Lager", keywords: ["lager", "halle", "standort"] },
  { name: "Wrench", label: "Werkzeug", keywords: ["werkzeug", "service", "reparatur"] },
  { name: "Hammer", label: "Werkstatt", keywords: ["hammer", "werkstatt", "bau"] },
  { name: "Archive", label: "Archiv", keywords: ["archiv", "bestand", "aufbewahrung"] },
  { name: "Shield", label: "Sicherheit", keywords: ["schutz", "sicherheit", "psa"] },
  { name: "ScanSearch", label: "Scan", keywords: ["scan", "prüfung", "identifikation"] },
  { name: "ClipboardList", label: "Liste", keywords: ["liste", "inventur", "check"] },
  { name: "FolderKanban", label: "Projekt", keywords: ["projekt", "ordnung", "kanban"] },
  { name: "LayoutGrid", label: "Raster", keywords: ["raster", "struktur", "kategorie"] }
] as const;

export function getNamedIcon(name?: string | null, fallback: keyof typeof iconRegistry = "Package") {
  if (!name) {
    return iconRegistry[fallback];
  }

  return iconRegistry[name as keyof typeof iconRegistry] ?? iconRegistry[fallback];
}
