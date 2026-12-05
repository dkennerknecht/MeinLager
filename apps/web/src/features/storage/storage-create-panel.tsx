"use client";

import { Warehouse } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SectionCard } from "@/components/ui/section-card";

type Props = {
  locations: { id: string; name: string; code?: string | null }[];
  shelves: { id: string; label: string }[];
  locationName: string;
  locationCode: string;
  shelfLocationId: string;
  shelfCode: string;
  shelfLabel: string;
  drawerShelfId: string;
  drawerCode: string;
  setLocationName: (value: string) => void;
  setLocationCode: (value: string) => void;
  setShelfLocationId: (value: string) => void;
  setShelfCode: (value: string) => void;
  setShelfLabel: (value: string) => void;
  setDrawerShelfId: (value: string) => void;
  setDrawerCode: (value: string) => void;
  onCreateLocation: () => void;
  onCreateShelf: () => void;
  onCreateDrawer: () => void;
  isSavingLocation: boolean;
  isSavingShelf: boolean;
  isSavingDrawer: boolean;
};

const inputClassName = "w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm text-ink";

export function StorageCreatePanel(props: Props) {
  const { locations, shelves, locationName, locationCode, shelfLocationId, shelfCode, shelfLabel, drawerShelfId, drawerCode,
    setLocationName, setLocationCode, setShelfLocationId, setShelfCode, setShelfLabel, setDrawerShelfId, setDrawerCode,
    onCreateLocation, onCreateShelf, onCreateDrawer, isSavingLocation, isSavingShelf, isSavingDrawer } = props;
  return (
      <SectionCard icon={Warehouse} title="Lagerstruktur anlegen">
        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-3 rounded-xl border border-border bg-surface-strong p-4">
            <h3 className="text-base font-semibold">Lagerort</h3>
            <input className={inputClassName} onChange={(event) => setLocationName(event.target.value)} aria-label="Name des Lagerorts" placeholder="Name" value={locationName} />
            <input className={inputClassName} onChange={(event) => setLocationCode(event.target.value)} aria-label="Code des Lagerorts" placeholder="Code" value={locationCode} />
            <Button disabled={!locationName || isSavingLocation} onClick={onCreateLocation} type="button">
              Lagerort speichern
            </Button>
          </div>
          <div className="space-y-3 rounded-xl border border-border bg-surface-strong p-4">
            <h3 className="text-base font-semibold">Regal</h3>
            <select className={inputClassName} onChange={(event) => setShelfLocationId(event.target.value)} aria-label="Lagerort des Regals" value={shelfLocationId}>
              <option value="">Lagerort wählen</option>
              {locations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.code || location.name}
                </option>
              ))}
            </select>
            <input className={inputClassName} onChange={(event) => setShelfCode(event.target.value)} aria-label="Regalcode" placeholder="Code, z. B. AA" value={shelfCode} />
            <input className={inputClassName} onChange={(event) => setShelfLabel(event.target.value)} aria-label="Regalbezeichnung" placeholder="Label, z. B. Kleinteilemagazin-AA" value={shelfLabel} />
            <Button disabled={!shelfLocationId || !shelfCode || isSavingShelf} onClick={onCreateShelf} type="button">
              Regal speichern
            </Button>
          </div>
          <div className="space-y-3 rounded-xl border border-border bg-surface-strong p-4">
            <h3 className="text-base font-semibold">Schublade</h3>
            <select className={inputClassName} onChange={(event) => setDrawerShelfId(event.target.value)} aria-label="Regal der Schublade" value={drawerShelfId}>
              <option value="">Regal wählen</option>
              {shelves.map((shelf) => (
                <option key={shelf.id} value={shelf.id}>
                  {shelf.label}
                </option>
              ))}
            </select>
            <input className={inputClassName} onChange={(event) => setDrawerCode(event.target.value)} aria-label="Schubladencode oder Bereich" placeholder="01 oder 01-30" value={drawerCode} />
            <Button
              disabled={!drawerShelfId || !drawerCode || isSavingDrawer}
              onClick={onCreateDrawer}
              type="button"
            >
              Schublade anlegen
            </Button>
          </div>
        </div>
      </SectionCard>
  );
}
