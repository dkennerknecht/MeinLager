"use client";

import { useMemo, useState } from "react";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Archive, ChevronDown, ChevronRight, ChevronUp, Layers3, Minus, Plus, Save, Trash2, Warehouse, X } from "lucide-react";

import { AnchoredErrorNotice } from "@/components/ui/anchored-error-notice";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatCard } from "@/components/ui/stat-card";
import { cn } from "@/lib/utils";
import {
  adjustDrawerBinCount,
  createDrawer,
  createDrawersBulk,
  deleteDrawer,
  deleteLocation,
  deleteShelf,
  createLocation,
  createShelf,
  updateDrawer,
  updateLocation,
  updateShelf
} from "@/features/storage/api";
import { useAdminStorageOverview } from "@/features/storage/hooks";
import { ApiRequestError } from "@/lib/api";

type AdminStorageOverview = {
  locations?: Array<{
    id: string;
    name: string;
    code?: string | null;
    shelves: Array<{
      id: string;
      code: string;
      label?: string | null;
      layout_blocks?: Array<{ rows: number; columns: number; position: number }>;
      drawers?: Array<{
        id: string;
        code: string;
        bins?: Array<{ id: string; code: string }>;
      }>;
      bins?: Array<{ id: string; code: string }>;
    }>;
  }>;
};

const inputClassName =
  "w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-hidden transition focus:border-accent/45 focus:bg-surface-strong";

type EditableFieldProps = {
  title: string;
  fields: Array<{ label: string; value: string; onChange: (value: string) => void; placeholder: string }>;
  onSave: () => void;
  saving?: boolean;
  compact?: boolean;
};

function EditableFieldCard({ title, fields, onSave, saving, compact = false }: EditableFieldProps) {
  return (
    <div className={cn("space-y-3 rounded-xl border border-border bg-surface-strong p-4", compact && "p-3")}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-ink">{title}</h3>
        <button
          className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-medium text-ink transition hover:border-accent/45 hover:text-accent disabled:opacity-50"
          disabled={saving}
          onClick={onSave}
          type="button"
        >
          <Save className="h-3.5 w-3.5" />
          Speichern
        </button>
      </div>
      <div className={cn("grid gap-3", fields.length > 1 && "md:grid-cols-2")}>
        {fields.map((field) => (
          <label className="space-y-1.5" key={`${title}-${field.label}`}>
            <span className="text-xs font-medium uppercase tracking-[0.18em] text-ink/48">{field.label}</span>
            <input className={inputClassName} onChange={(event) => field.onChange(event.target.value)} placeholder={field.placeholder} value={field.value} />
          </label>
        ))}
      </div>
    </div>
  );
}

export default function AdminStoragePage() {
  const queryClient = useQueryClient();
  const { data } = useAdminStorageOverview();
  const locations = (data as AdminStorageOverview | undefined)?.locations ?? [];
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const shelves = useMemo(
    () =>
      locations.flatMap((location) =>
        location.shelves.map((shelf) => ({
          id: shelf.id,
          label: `${location.code || location.name} / ${shelf.code}${shelf.label ? ` · ${shelf.label}` : ""}`
        }))
      ),
    [locations]
  );

  const drawers = useMemo(
    () =>
      locations.flatMap((location) =>
        location.shelves.flatMap((shelf) =>
          (shelf.drawers ?? []).map((drawer) => ({
            id: drawer.id,
            label: `${location.code || location.name} / ${shelf.code} / ${drawer.code || drawer.id}`
          }))
        )
      ),
    [locations]
  );

  const binCount = useMemo(
    () =>
      locations.reduce(
        (sum, location) =>
          sum +
          location.shelves.reduce(
            (shelfSum, shelf) =>
              shelfSum + (shelf.bins?.length ?? 0) + (shelf.drawers ?? []).reduce((drawerSum, drawer) => drawerSum + (drawer.bins?.length ?? 0), 0),
            0
          ),
        0
      ),
    [locations]
  );

  const shelvesWithoutLabel = useMemo(
    () =>
      locations.flatMap((location) =>
        location.shelves
          .filter((shelf) => !shelf.label?.trim())
          .map((shelf) => ({
            id: shelf.id,
            locationName: location.code || location.name,
            code: shelf.code
          }))
      ),
    [locations]
  );

  const [locationName, setLocationName] = useState("");
  const [locationCode, setLocationCode] = useState("");
  const [shelfLocationId, setShelfLocationId] = useState("");
  const [shelfCode, setShelfCode] = useState("");
  const [shelfLabel, setShelfLabel] = useState("");
  const [drawerShelfId, setDrawerShelfId] = useState("");
  const [drawerCode, setDrawerCode] = useState("");
  const [locationEdits, setLocationEdits] = useState<Record<string, { name: string; code: string }>>({});
  const [shelfEdits, setShelfEdits] = useState<Record<string, { code: string; label: string; layout_blocks: Array<{ rows: number; columns: number; position: number }> }>>({});
  const [drawerEdits, setDrawerEdits] = useState<Record<string, { code: string }>>({});
  const [openLocations, setOpenLocations] = useState<Record<string, boolean>>({});
  const [openShelves, setOpenShelves] = useState<Record<string, boolean>>({});
  const [openDrawers, setOpenDrawers] = useState<Record<string, boolean>>({});
  const [newDrawerByShelf, setNewDrawerByShelf] = useState<Record<string, { code: string }>>({});
  const [drawerBinCountEdits, setDrawerBinCountEdits] = useState<Record<string, string>>({});
  const [layoutFeedbackByShelf, setLayoutFeedbackByShelf] = useState<Record<string, string>>({});
  const [deleteIntent, setDeleteIntent] = useState<{
    type: "location" | "shelf" | "drawer";
    id: string;
    force: boolean;
    message: string;
  } | null>(null);

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["storage-overview"] });
    await queryClient.invalidateQueries({ queryKey: ["admin-storage-overview"] });
  };

  const toggleLocation = (id: string) => {
    setOpenLocations((current) => ({ ...current, [id]: !(current[id] ?? false) }));
  };

  const toggleShelf = (id: string) => {
    setOpenShelves((current) => ({ ...current, [id]: !(current[id] ?? false) }));
  };

  const toggleDrawer = (id: string) => {
    setOpenDrawers((current) => ({ ...current, [id]: !(current[id] ?? false) }));
  };

  const handleError = (error: Error) => setErrorMessage(error.message);

  const locationMutation = useMutation({
    mutationFn: () => createLocation({ name: locationName, code: locationCode || undefined }),
    onSuccess: async () => {
      setLocationName("");
      setLocationCode("");
      setErrorMessage(null);
      await refresh();
    },
    onError: handleError
  });

  const shelfMutation = useMutation({
    mutationFn: () =>
      createShelf({
        location_id: shelfLocationId,
        code: shelfCode,
        label: shelfLabel || undefined
      }),
    onSuccess: async () => {
      setShelfCode("");
      setShelfLabel("");
      setErrorMessage(null);
      await refresh();
    },
    onError: handleError
  });

  const drawerMutation = useMutation({
    mutationFn: (payload: { shelf_id: string; code: string }) => createDrawer(payload),
    onSuccess: async () => {
      setDrawerCode("");
      setErrorMessage(null);
      await refresh();
    },
    onError: handleError
  });

  const drawerBulkMutation = useMutation({
    mutationFn: (payload: { shelf_id: string; code_range: string }) => createDrawersBulk(payload),
    onSuccess: async () => {
      setDrawerCode("");
      setErrorMessage(null);
      await refresh();
    },
    onError: handleError
  });

  const updateLocationMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: { name: string; code?: string } }) => updateLocation(id, payload),
    onSuccess: async () => {
      setErrorMessage(null);
      await refresh();
    },
    onError: handleError
  });

  const updateShelfMutation = useMutation({
    mutationFn: ({
      id,
      payload,
      feedback,
    }: {
      id: string;
      payload: { code: string; label?: string; layout_blocks?: Array<{ rows: number; columns: number; position: number }> };
      feedback?: { shelfId: string; message: string | null };
    }) => updateShelf(id, payload),
    onSuccess: async (_data, variables) => {
      setErrorMessage(null);
      if (variables.feedback) {
        const { shelfId, message } = variables.feedback;
        setLayoutFeedbackByShelf((current) => {
          const next = { ...current };
          if (message) {
            next[shelfId] = message;
          } else {
            delete next[shelfId];
          }
          return next;
        });
      }
      await refresh();
    },
    onError: handleError
  });

  const updateDrawerMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: { code: string } }) => updateDrawer(id, payload),
    onSuccess: async () => {
      setErrorMessage(null);
      await refresh();
    },
    onError: handleError
  });

  const adjustDrawerBinCountMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: { target_count: number; code_prefix?: string } }) => adjustDrawerBinCount(id, payload),
    onSuccess: async () => {
      setErrorMessage(null);
      await refresh();
    },
    onError: handleError
  });

  const locationDeleteMutation = useMutation({
    mutationFn: ({ id, force }: { id: string; force: boolean }) => deleteLocation(id, force),
    onSuccess: async () => {
      setDeleteIntent(null);
      setErrorMessage(null);
      await refresh();
    },
    onError: (error: Error) => {
      if (error instanceof ApiRequestError && error.status === 409 && error.message.includes("Confirm deletion again")) {
        setDeleteIntent((current) =>
          current
            ? { ...current, force: true, message: error.message }
            : null
        );
        return;
      }
      handleError(error);
    }
  });

  const shelfDeleteMutation = useMutation({
    mutationFn: ({ id, force }: { id: string; force: boolean }) => deleteShelf(id, force),
    onSuccess: async () => {
      setDeleteIntent(null);
      setErrorMessage(null);
      await refresh();
    },
    onError: (error: Error) => {
      if (error instanceof ApiRequestError && error.status === 409 && error.message.includes("Confirm deletion again")) {
        setDeleteIntent((current) =>
          current
            ? { ...current, force: true, message: error.message }
            : null
        );
        return;
      }
      handleError(error);
    }
  });

  const drawerDeleteMutation = useMutation({
    mutationFn: ({ id, force }: { id: string; force: boolean }) => deleteDrawer(id, force),
    onSuccess: async () => {
      setDeleteIntent(null);
      setErrorMessage(null);
      await refresh();
    },
    onError: (error: Error) => {
      if (error instanceof ApiRequestError && error.status === 409 && error.message.includes("Confirm deletion again")) {
        setDeleteIntent((current) =>
          current
            ? { ...current, force: true, message: error.message }
            : null
        );
        return;
      }
      handleError(error);
    }
  });

  const runDelete = (type: "location" | "shelf" | "drawer", id: string, force = false) => {
    setErrorMessage(null);
    if (type === "location") {
      locationDeleteMutation.mutate({ id, force });
      return;
    }
    if (type === "shelf") {
      shelfDeleteMutation.mutate({ id, force });
      return;
    }
    drawerDeleteMutation.mutate({ id, force });
  };

  const applyDrawerBinCount = (drawerId: string, targetCount: number) => {
    const normalized = Math.max(0, targetCount);
    setDrawerBinCountEdits((current) => ({ ...current, [drawerId]: String(normalized) }));
    adjustDrawerBinCountMutation.mutate({
      id: drawerId,
      payload: { target_count: normalized, code_prefix: "" }
    });
  };

  const submitDrawerCreate = (
    payload: { shelf_id: string; codeOrRange: string },
    onSuccess?: () => Promise<void> | void
  ) => {
    const codeOrRange = payload.codeOrRange.trim();
    if (!codeOrRange) {
      return;
    }
    if (codeOrRange.includes("-")) {
      drawerBulkMutation.mutate(
        { shelf_id: payload.shelf_id, code_range: codeOrRange },
        {
          onSuccess: async () => {
            setErrorMessage(null);
            await refresh();
            await onSuccess?.();
          }
        }
      );
      return;
    }
    drawerMutation.mutate(
      { shelf_id: payload.shelf_id, code: codeOrRange },
      {
        onSuccess: async () => {
          setErrorMessage(null);
          await refresh();
          await onSuccess?.();
        }
      }
    );
  };

  const buildLayoutFeedback = (currentDrawerCount: number, nextRequiredCount: number) => {
    const removed = Math.max(0, currentDrawerCount - nextRequiredCount);
    if (removed > 0) {
      return `${removed} leere Schubladen automatisch entfernt.`;
    }
    const created = Math.max(0, nextRequiredCount - currentDrawerCount);
    if (created > 0) {
      return `${created} Schubladen automatisch erzeugt.`;
    }
    return null;
  };

  const persistShelfEdit = (
    shelfId: string,
    nextEdit: { code: string; label: string; layout_blocks: Array<{ rows: number; columns: number; position: number }> },
    currentDrawerCount: number
  ) => {
    const nextRequiredCount = nextEdit.layout_blocks.reduce((sum, block) => sum + block.rows * block.columns, 0);
    updateShelfMutation.mutate({
      id: shelfId,
      payload: {
        code: nextEdit.code,
        label: nextEdit.label || undefined,
        layout_blocks: nextEdit.layout_blocks,
      },
      feedback: {
        shelfId,
        message: buildLayoutFeedback(currentDrawerCount, nextRequiredCount),
      },
    });
  };

  const updateShelfLayoutBlock = (
    shelfId: string,
    blockIndex: number,
    key: "rows" | "columns",
    value: string,
    fallbackEdit: { code: string; label: string; layout_blocks: Array<{ rows: number; columns: number; position: number }> }
  ) => {
    const normalizedValue = Math.max(1, Number(value) || 1);
    setShelfEdits((current) => {
      const existing = current[shelfId] ?? fallbackEdit;
      const nextBlocks = existing.layout_blocks.map((block, index) => (index === blockIndex ? { ...block, [key]: normalizedValue } : block));
      return { ...current, [shelfId]: { ...existing, layout_blocks: nextBlocks } };
    });
  };

  const addShelfLayoutBlock = (
    shelfId: string,
    fallbackEdit: { code: string; label: string; layout_blocks: Array<{ rows: number; columns: number; position: number }> }
  ) => {
    setShelfEdits((current) => {
      const existing = current[shelfId] ?? fallbackEdit;
      const nextEdit = {
        ...existing,
        layout_blocks: [...existing.layout_blocks, { rows: 1, columns: 1, position: existing.layout_blocks.length }],
      };
      return {
        ...current,
        [shelfId]: nextEdit,
      };
    });
  };

  const removeShelfLayoutBlock = (
    shelfId: string,
    blockIndex: number,
    fallbackEdit: { code: string; label: string; layout_blocks: Array<{ rows: number; columns: number; position: number }> }
  ) => {
    setShelfEdits((current) => {
      const existing = current[shelfId] ?? fallbackEdit;
      const nextEdit = {
        ...existing,
        layout_blocks: existing.layout_blocks
          .filter((_, index) => index !== blockIndex)
          .map((block, index) => ({ ...block, position: index })),
      };
      return {
        ...current,
        [shelfId]: nextEdit,
      };
    });
  };

  const moveShelfLayoutBlock = (
    shelfId: string,
    blockIndex: number,
    direction: -1 | 1,
    fallbackEdit: { code: string; label: string; layout_blocks: Array<{ rows: number; columns: number; position: number }> }
  ) => {
    setShelfEdits((current) => {
      const existing = current[shelfId] ?? fallbackEdit;
      const nextIndex = blockIndex + direction;
      if (nextIndex < 0 || nextIndex >= existing.layout_blocks.length) {
        return current;
      }
      const nextBlocks = [...existing.layout_blocks];
      [nextBlocks[blockIndex], nextBlocks[nextIndex]] = [nextBlocks[nextIndex], nextBlocks[blockIndex]];
      const nextEdit = {
        ...existing,
        layout_blocks: nextBlocks.map((block, index) => ({ ...block, position: index })),
      };
      return {
        ...current,
        [shelfId]: nextEdit,
      };
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Lagerstruktur"
        subtitle="Admin"
        description="Lagerorte, Regale, Schubladen und Fächer zentral anlegen, prüfen und bearbeiten."
        meta={[`${locations.length} Lagerorte`, `${shelves.length} Regale`, `${drawers.length} Schubladen`, `${binCount} Fächer`]}
      />
      <div className="grid gap-4 md:grid-cols-4">
        <StatCard icon={Warehouse} label="Lagerorte" tone="accent" value={locations.length} />
        <StatCard icon={Layers3} label="Regale" value={shelves.length} />
        <StatCard icon={Archive} label="Schubladen" value={drawers.length} />
        <StatCard icon={Archive} label="Fächer" value={binCount} />
      </div>
      {shelvesWithoutLabel.length ? (
        <SectionCard icon={AlertTriangle} title="Regal-Labels nachziehen">
          <div className="grid gap-3 xl:grid-cols-2">
            {shelvesWithoutLabel.map((shelf) => (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-warning/35 bg-warning-soft/70 px-4 py-3" key={shelf.id}>
                <div>
                  <p className="text-sm font-semibold text-ink">{shelf.locationName} / {shelf.code}</p>
                  <p className="text-xs text-ink/62">Diesem Regal fehlt noch ein sprechendes Label.</p>
                </div>
                <button
                  className="rounded-xl border border-warning/35 bg-surface px-3 py-2 text-xs font-medium text-warning transition hover:bg-surface-strong"
                  onClick={() => {
                    const location = locations.find((entry) => entry.shelves.some((entryShelf) => entryShelf.id === shelf.id));
                    if (location) {
                      setOpenLocations((current) => ({ ...current, [location.id]: true }));
                    }
                    setOpenShelves((current) => ({ ...current, [shelf.id]: true }));
                  }}
                  type="button"
                >
                  Bearbeiten
                </button>
              </div>
            ))}
          </div>
        </SectionCard>
      ) : null}
      <AnchoredErrorNotice message={errorMessage} />

      <SectionCard icon={Warehouse} title="Lagerstruktur anlegen">
        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-3 rounded-xl border border-border bg-surface-strong p-4">
            <h3 className="text-base font-semibold">Lagerort</h3>
            <input className={inputClassName} onChange={(event) => setLocationName(event.target.value)} placeholder="Name" value={locationName} />
            <input className={inputClassName} onChange={(event) => setLocationCode(event.target.value)} placeholder="Code" value={locationCode} />
            <button className="rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-accent-contrast shadow-sm disabled:opacity-50" disabled={!locationName || locationMutation.isPending} onClick={() => locationMutation.mutate()} type="button">
              Lagerort speichern
            </button>
          </div>
          <div className="space-y-3 rounded-xl border border-border bg-surface-strong p-4">
            <h3 className="text-base font-semibold">Regal</h3>
            <select className={inputClassName} onChange={(event) => setShelfLocationId(event.target.value)} value={shelfLocationId}>
              <option value="">Lagerort wählen</option>
              {locations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.code || location.name}
                </option>
              ))}
            </select>
            <input className={inputClassName} onChange={(event) => setShelfCode(event.target.value)} placeholder="Code, z. B. AA" value={shelfCode} />
            <input className={inputClassName} onChange={(event) => setShelfLabel(event.target.value)} placeholder="Label, z. B. Kleinteilemagazin-AA" value={shelfLabel} />
            <button className="rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-accent-contrast shadow-sm disabled:opacity-50" disabled={!shelfLocationId || !shelfCode || shelfMutation.isPending} onClick={() => shelfMutation.mutate()} type="button">
              Regal speichern
            </button>
          </div>
          <div className="space-y-3 rounded-xl border border-border bg-surface-strong p-4">
            <h3 className="text-base font-semibold">Schublade</h3>
            <select className={inputClassName} onChange={(event) => setDrawerShelfId(event.target.value)} value={drawerShelfId}>
              <option value="">Regal wählen</option>
              {shelves.map((shelf) => (
                <option key={shelf.id} value={shelf.id}>
                  {shelf.label}
                </option>
              ))}
            </select>
            <input className={inputClassName} onChange={(event) => setDrawerCode(event.target.value)} placeholder="01 oder 01-30" value={drawerCode} />
            <button
              className="rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-accent-contrast shadow-sm disabled:opacity-50"
              disabled={!drawerShelfId || !drawerCode || drawerMutation.isPending || drawerBulkMutation.isPending}
              onClick={() => submitDrawerCreate({ shelf_id: drawerShelfId, codeOrRange: drawerCode }, () => setDrawerCode(""))}
              type="button"
            >
              Schublade anlegen
            </button>
          </div>
        </div>
      </SectionCard>

      <SectionCard icon={Layers3} title="Bestehende Lagerstruktur">
        {locations.length === 0 ? (
          <p className="text-sm text-ink/64">Noch keine Lagerstruktur vorhanden.</p>
        ) : (
          <div className="space-y-5">
            {locations.map((location, locationIndex) => {
              const locationEdit = locationEdits[location.id] ?? { name: location.name, code: location.code ?? "" };
              const locationOpen = openLocations[location.id] ?? locationIndex === 0;
              return (
                <div className="space-y-4 rounded-2xl border border-border bg-surface-strong p-5" key={location.id}>
                  <button
                    className="flex w-full items-center justify-between rounded-xl border border-border bg-surface px-4 py-3 text-left transition hover:border-accent/35"
                    onClick={() => toggleLocation(location.id)}
                    type="button"
                  >
                    <div>
                      <div className="text-sm font-semibold text-ink">{location.name}</div>
                      <div className="text-xs text-ink/58">
                        {location.code || "Ohne Code"} · {location.shelves.length} Regale
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        className="rounded-lg border border-danger/25 bg-danger-soft/40 p-2 text-danger transition hover:bg-danger-soft"
                        onClick={(event) => {
                          event.stopPropagation();
                          setDeleteIntent({
                            type: "location",
                            id: location.id,
                            force: false,
                            message: "Lagerort löschen?"
                          });
                          setOpenLocations((current) => ({ ...current, [location.id]: true }));
                        }}
                        type="button"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                      {locationOpen ? <ChevronDown className="h-4 w-4 text-ink/58" /> : <ChevronRight className="h-4 w-4 text-ink/58" />}
                    </div>
                  </button>

                  {locationOpen ? (
                    <div className="space-y-4">
                      {deleteIntent?.type === "location" && deleteIntent.id === location.id ? (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/35 bg-danger-soft px-4 py-3">
                          <div>
                            <p className="text-sm font-semibold text-danger">{deleteIntent.message}</p>
                            <p className="text-xs text-danger/80">
                              {deleteIntent.force ? "Die komplette Unterstruktur wird jetzt entfernt." : "Wenn noch Regale vorhanden sind, ist eine zweite Bestätigung nötig."}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              className="rounded-xl border border-border bg-surface px-3 py-2 text-xs font-medium text-ink transition hover:bg-surface-strong"
                              onClick={() => setDeleteIntent(null)}
                              type="button"
                            >
                              <X className="h-4 w-4" />
                            </button>
                            <button
                              className="rounded-xl bg-danger px-3 py-2 text-xs font-medium text-white transition disabled:opacity-50"
                              disabled={locationDeleteMutation.isPending}
                              onClick={() => runDelete("location", location.id, deleteIntent.force)}
                              type="button"
                            >
                              {deleteIntent.force ? "Struktur endgültig löschen" : "Löschen bestätigen"}
                            </button>
                          </div>
                        </div>
                      ) : null}
                      <EditableFieldCard
                        fields={[
                          {
                            label: "Name",
                            value: locationEdit.name,
                            placeholder: "Name des Lagerorts",
                            onChange: (value) => setLocationEdits((current) => ({ ...current, [location.id]: { ...locationEdit, name: value } }))
                          },
                          {
                            label: "Code",
                            value: locationEdit.code,
                            placeholder: "Code",
                            onChange: (value) => setLocationEdits((current) => ({ ...current, [location.id]: { ...locationEdit, code: value } }))
                          }
                        ]}
                        onSave={() => updateLocationMutation.mutate({ id: location.id, payload: { name: locationEdit.name, code: locationEdit.code || undefined } })}
                        saving={updateLocationMutation.isPending}
                        title={`Lagerort ${location.code || location.name}`}
                      />

                      <div className="space-y-3 pl-0 md:pl-4">
                        {[...location.shelves]
                          .sort((left, right) => left.code.localeCompare(right.code, "de", { numeric: true, sensitivity: "base" }))
                          .map((shelf, shelfIndex) => {
                      const shelfEdit = shelfEdits[shelf.id] ?? {
                        code: shelf.code,
                        label: shelf.label ?? "",
                        layout_blocks: [...(shelf.layout_blocks ?? [])].sort((left, right) => left.position - right.position)
                      };
                      const requiredDrawerCount = shelfEdit.layout_blocks.reduce((sum, block) => sum + block.rows * block.columns, 0);
                      const existingDrawerCount = shelf.drawers?.length ?? 0;
                      const layoutDrawerCount = Math.min(existingDrawerCount, requiredDrawerCount);
                      const extraDrawerCount = Math.max(0, existingDrawerCount - requiredDrawerCount);
                      const shelfOpen = openShelves[shelf.id] ?? (shelfIndex === 0 || !shelf.label?.trim());
                      return (
                        <div className={cn("space-y-3 rounded-xl border bg-surface p-4", shelf.label?.trim() ? "border-border/80" : "border-warning/35 bg-warning-soft/35")} key={shelf.id}>
                          <button
                            className="flex w-full items-center justify-between rounded-xl border border-border bg-surface-strong px-4 py-3 text-left transition hover:border-accent/35"
                            onClick={() => toggleShelf(shelf.id)}
                            type="button"
                          >
                            <div>
                              <div className="text-sm font-semibold text-ink">Regal {shelf.code}</div>
                              <div className="text-xs text-ink/58">
                                {shelf.label || "Label fehlt"} · {(shelf.drawers?.length ?? 0) + (shelf.bins?.length ?? 0)} Untereinträge
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                className="rounded-lg border border-danger/25 bg-danger-soft/40 p-2 text-danger transition hover:bg-danger-soft"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setDeleteIntent({
                                    type: "shelf",
                                    id: shelf.id,
                                    force: false,
                                    message: `Regal ${shelf.code} löschen?`
                                  });
                                  setOpenShelves((current) => ({ ...current, [shelf.id]: true }));
                                }}
                                type="button"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                              {shelfOpen ? <ChevronDown className="h-4 w-4 text-ink/58" /> : <ChevronRight className="h-4 w-4 text-ink/58" />}
                            </div>
                          </button>

                          {shelfOpen ? (
                            <>
                              {deleteIntent?.type === "shelf" && deleteIntent.id === shelf.id ? (
                                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/35 bg-danger-soft px-4 py-3">
                                  <div>
                                    <p className="text-sm font-semibold text-danger">{deleteIntent.message}</p>
                                    <p className="text-xs text-danger/80">
                                      {deleteIntent.force ? "Schubladen und Fächer unter diesem Regal werden mit entfernt. Zugewiesene Artikel wechseln auf Eingehend." : "Wenn noch Unterstrukturen vorhanden sind, ist eine zweite Bestätigung nötig. Zugewiesene Artikel wechseln dabei auf Eingehend."}
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <button
                                      className="rounded-xl border border-border bg-surface px-3 py-2 text-xs font-medium text-ink transition hover:bg-surface-strong"
                                      onClick={() => setDeleteIntent(null)}
                                      type="button"
                                    >
                                      <X className="h-4 w-4" />
                                    </button>
                                    <button
                                      className="rounded-xl bg-danger px-3 py-2 text-xs font-medium text-white transition disabled:opacity-50"
                                      disabled={shelfDeleteMutation.isPending}
                                      onClick={() => runDelete("shelf", shelf.id, deleteIntent.force)}
                                      type="button"
                                    >
                                      {deleteIntent.force ? "Regal endgültig löschen" : "Löschen bestätigen"}
                                    </button>
                                  </div>
                                </div>
                              ) : null}
                              {!shelf.label?.trim() ? (
                                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/35 bg-warning-soft/70 px-4 py-3">
                                  <div>
                                    <p className="text-sm font-semibold text-ink">Altes Regal ohne Label</p>
                                    <p className="text-xs text-ink/62">Bitte ein sprechendes Label wie `Kleinteilemagazin-AA` ergänzen.</p>
                                  </div>
                                  <button
                                    className="rounded-xl border border-warning/35 bg-surface px-3 py-2 text-xs font-medium text-warning transition hover:bg-surface-strong"
                                    onClick={() =>
                                      setShelfEdits((current) => ({
                                        ...current,
                                        [shelf.id]: {
                                          ...(current[shelf.id] ?? { code: shelf.code, label: shelf.label ?? "", layout_blocks: [...(shelf.layout_blocks ?? [])] }),
                                          label: current[shelf.id]?.label || shelf.code
                                        }
                                      }))
                                    }
                                    type="button"
                                  >
                                    Code als Startwert
                                  </button>
                                </div>
                              ) : null}
                              <div className="space-y-4 rounded-xl border border-border bg-surface-strong p-4">
                                <div className="grid gap-3 xl:grid-cols-[minmax(120px,0.5fr)_minmax(220px,1fr)_48px_minmax(160px,0.5fr)_48px] xl:items-end">
                                  <label className="space-y-1.5">
                                    <span className="text-xs font-medium uppercase tracking-[0.18em] text-ink/48">Code</span>
                                    <input
                                      className={inputClassName}
                                      onChange={(event) => setShelfEdits((current) => ({ ...current, [shelf.id]: { ...shelfEdit, code: event.target.value } }))}
                                      placeholder="AA"
                                      value={shelfEdit.code}
                                    />
                                  </label>
                                  <label className="space-y-1.5">
                                    <span className="text-xs font-medium uppercase tracking-[0.18em] text-ink/48">Label</span>
                                    <input
                                      className={inputClassName}
                                      onChange={(event) => setShelfEdits((current) => ({ ...current, [shelf.id]: { ...shelfEdit, label: event.target.value } }))}
                                      placeholder="Kleinteilemagazin-AA"
                                      value={shelfEdit.label}
                                    />
                                  </label>
                                  <button
                                    aria-label="Regal speichern"
                                    className="inline-flex h-[50px] w-[48px] items-center justify-center rounded-xl border border-border bg-surface px-3 py-3 text-sm font-medium text-ink transition hover:border-accent/45 hover:text-accent disabled:opacity-50"
                                    disabled={updateShelfMutation.isPending}
                                    onClick={() => persistShelfEdit(shelf.id, shelfEdit, existingDrawerCount)}
                                    type="button"
                                  >
                                    <Save className="h-4 w-4" />
                                  </button>
                                  <label className="space-y-1.5">
                                    <span className="text-xs font-medium uppercase tracking-[0.18em] text-ink/48">Schublade hinzufügen</span>
                                    <input
                                      className={inputClassName}
                                      onChange={(event) =>
                                        setNewDrawerByShelf((current) => ({
                                          ...current,
                                          [shelf.id]: { ...(current[shelf.id] ?? { code: "" }), code: event.target.value }
                                        }))
                                      }
                                      placeholder="01 oder 01-30"
                                      value={newDrawerByShelf[shelf.id]?.code ?? ""}
                                    />
                                  </label>
                                  <button
                                    aria-label="Schublade anlegen"
                                    className="inline-flex h-[50px] w-[48px] items-center justify-center rounded-xl bg-accent px-3 py-3 text-sm font-medium text-accent-contrast shadow-sm disabled:opacity-50"
                                    disabled={!newDrawerByShelf[shelf.id]?.code || drawerMutation.isPending || drawerBulkMutation.isPending}
                                    onClick={() =>
                                      submitDrawerCreate(
                                        { shelf_id: shelf.id, codeOrRange: newDrawerByShelf[shelf.id]?.code ?? "" },
                                        async () => {
                                          setNewDrawerByShelf((current) => ({ ...current, [shelf.id]: { code: "" } }));
                                        }
                                      )
                                    }
                                    type="button"
                                  >
                                    <Plus className="h-4 w-4" />
                                  </button>
                                </div>
                                <div className="space-y-3 rounded-xl border border-border/70 bg-surface p-3">
                                  <div className="flex items-center justify-between gap-3">
                                    <div>
                                      <p className="text-sm font-semibold text-ink">Regal-Layout</p>
                                      <p className="text-xs text-ink/58">Optionales Raster für die Lageransicht. Mehrere Blöcke werden zeilenweise gefüllt.</p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <button
                                        className="rounded-xl bg-accent px-3 py-2 text-xs font-medium text-accent-contrast shadow-sm transition hover:opacity-95 disabled:opacity-50"
                                        disabled={updateShelfMutation.isPending}
                                        onClick={() => persistShelfEdit(shelf.id, shelfEdit, existingDrawerCount)}
                                        type="button"
                                      >
                                        Anwenden
                                      </button>
                                      {shelfEdit.layout_blocks.length ? (
                                        <button
                                          className="rounded-xl border border-danger/25 bg-danger-soft/40 px-3 py-2 text-xs font-medium text-danger transition hover:bg-danger-soft"
                                          onClick={() => {
                                            const nextEdit = { ...shelfEdit, layout_blocks: [] };
                                            setShelfEdits((current) => ({ ...current, [shelf.id]: nextEdit }));
                                          }}
                                          type="button"
                                        >
                                          Layout entfernen
                                        </button>
                                      ) : null}
                                      <button
                                        className="rounded-xl border border-border bg-surface-strong px-3 py-2 text-xs font-medium text-ink transition hover:border-accent/45 hover:text-accent"
                                        onClick={() => addShelfLayoutBlock(shelf.id, shelfEdit)}
                                        type="button"
                                      >
                                        Block hinzufügen
                                      </button>
                                    </div>
                                  </div>
                                  {shelfEdit.layout_blocks.length ? (
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="rounded-full border border-border bg-surface-strong px-3 py-1 text-xs font-medium text-ink/78">
                                        {requiredDrawerCount} Plätze
                                      </span>
                                      <span className="rounded-full border border-border bg-surface-strong px-3 py-1 text-xs font-medium text-ink/78">
                                        {layoutDrawerCount}/{requiredDrawerCount} im Layout
                                      </span>
                                      {extraDrawerCount > 0 ? (
                                        <span className="rounded-full border border-warning/25 bg-warning-soft/60 px-3 py-1 text-xs font-medium text-warning">
                                          {extraDrawerCount} zusätzlich außerhalb des Layouts
                                        </span>
                                      ) : null}
                                    </div>
                                  ) : null}
                                  {layoutFeedbackByShelf[shelf.id] ? (
                                    <div className="rounded-xl border border-success/25 bg-success/10 px-3 py-2 text-xs font-medium text-success">
                                      {layoutFeedbackByShelf[shelf.id]}
                                    </div>
                                  ) : null}
                                  <p className="text-xs text-ink/58">Neue oder geänderte Blöcke werden erst mit `Anwenden` übernommen.</p>
                                  {shelfEdit.layout_blocks.length ? (
                                    <div className="space-y-2">
                                      {shelfEdit.layout_blocks.map((block, blockIndex) => (
                                        <div className="grid gap-2 md:grid-cols-[96px_96px_40px_40px_40px]" key={`${shelf.id}-layout-${blockIndex}`}>
                                          <input
                                            className={inputClassName}
                                            inputMode="numeric"
                                            min="1"
                                            onChange={(event) => updateShelfLayoutBlock(shelf.id, blockIndex, "columns", event.target.value, shelfEdit)}
                                            placeholder="Spalten"
                                            type="number"
                                            value={block.columns}
                                          />
                                          <input
                                            className={inputClassName}
                                            inputMode="numeric"
                                            min="1"
                                            onChange={(event) => updateShelfLayoutBlock(shelf.id, blockIndex, "rows", event.target.value, shelfEdit)}
                                            placeholder="Zeilen"
                                            type="number"
                                            value={block.rows}
                                          />
                                          <button
                                            aria-label="Block nach oben"
                                            className="inline-flex h-[50px] w-[40px] items-center justify-center rounded-xl border border-border bg-surface-strong text-ink transition hover:border-accent/45 hover:text-accent disabled:opacity-40"
                                            disabled={blockIndex === 0}
                                            onClick={() => moveShelfLayoutBlock(shelf.id, blockIndex, -1, shelfEdit)}
                                            type="button"
                                          >
                                            <ChevronUp className="h-4 w-4" />
                                          </button>
                                          <button
                                            aria-label="Block nach unten"
                                            className="inline-flex h-[50px] w-[40px] items-center justify-center rounded-xl border border-border bg-surface-strong text-ink transition hover:border-accent/45 hover:text-accent disabled:opacity-40"
                                            disabled={blockIndex === shelfEdit.layout_blocks.length - 1}
                                            onClick={() => moveShelfLayoutBlock(shelf.id, blockIndex, 1, shelfEdit)}
                                            type="button"
                                          >
                                            <ChevronDown className="h-4 w-4" />
                                          </button>
                                          <button
                                            aria-label="Block entfernen"
                                            className="inline-flex h-[50px] w-[40px] items-center justify-center rounded-xl border border-danger/25 bg-danger-soft/40 text-danger transition hover:bg-danger-soft"
                                            onClick={() => removeShelfLayoutBlock(shelf.id, blockIndex, shelfEdit)}
                                            type="button"
                                          >
                                            <Trash2 className="h-4 w-4" />
                                          </button>
                                        </div>
                                      ))}
                                    </div>
                                  ) : (
                                    <p className="text-xs text-ink/58">Kein Layout aktiv. Das Regal wird im Lager ohne Raster angezeigt.</p>
                                  )}
                                </div>
                              </div>

                              <div className="grid gap-3 lg:grid-cols-1">

                                {(shelf.bins?.length ?? 0) > 0 ? (
                                  <div className="space-y-3 rounded-xl border border-warning/30 bg-warning-soft/45 p-4">
                                    <div>
                                      <h4 className="text-sm font-semibold text-ink">Direkte Regalfächer</h4>
                                      <p className="text-xs text-ink/62">Alte Struktur. Neue Fächer werden nur noch über die Anzahl der Schubladen erzeugt.</p>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                      {shelf.bins?.map((bin) => (
                                        <span className="rounded-lg border border-warning/30 bg-surface px-3 py-1.5 text-xs font-medium text-ink" key={bin.id}>
                                          {shelf.code}.{bin.code}
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                ) : null}
                              </div>

                              {(shelf.drawers?.length ?? 0) > 0 ? (
                                <div className="space-y-3">
                                  {shelf.drawers?.map((drawer, drawerIndex) => {
                                const drawerEdit = drawerEdits[drawer.id] ?? { code: drawer.code };
                                const drawerOpen = openDrawers[drawer.id] ?? drawerIndex === 0;
                                return (
                                  <div className="space-y-3 rounded-xl border border-border bg-surface-strong p-4" key={drawer.id}>
                                    <button
                                      className="flex w-full items-center justify-between rounded-xl border border-border bg-surface px-4 py-3 text-left transition hover:border-accent/35"
                                      onClick={() => toggleDrawer(drawer.id)}
                                      type="button"
                                    >
                                      <div>
                                        <div className="text-sm font-semibold text-ink">Schublade {drawer.code}</div>
                                        <div className="text-xs text-ink/58">{shelf.code}-{drawer.code} · {drawer.bins?.length ?? 0} Fächer</div>
                                      </div>
                                      <div className="flex items-center gap-2">
                                        <button
                                          className="rounded-lg border border-danger/25 bg-danger-soft/40 p-2 text-danger transition hover:bg-danger-soft"
                                          onClick={(event) => {
                                            event.stopPropagation();
                                            setDeleteIntent({
                                              type: "drawer",
                                              id: drawer.id,
                                              force: false,
                                              message: `Schublade ${drawer.code} löschen?`
                                            });
                                            setOpenDrawers((current) => ({ ...current, [drawer.id]: true }));
                                          }}
                                          type="button"
                                        >
                                          <Trash2 className="h-4 w-4" />
                                        </button>
                                        {drawerOpen ? <ChevronDown className="h-4 w-4 text-ink/58" /> : <ChevronRight className="h-4 w-4 text-ink/58" />}
                                      </div>
                                    </button>

                                    {drawerOpen ? (
                                      <>
                                        {deleteIntent?.type === "drawer" && deleteIntent.id === drawer.id ? (
                                          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/35 bg-danger-soft px-4 py-3">
                                            <div>
                                              <p className="text-sm font-semibold text-danger">{deleteIntent.message}</p>
                                              <p className="text-xs text-danger/80">
                                                {deleteIntent.force ? "Alle Fächer in dieser Schublade werden mit entfernt." : "Wenn noch Fächer vorhanden sind, ist eine zweite Bestätigung nötig."}
                                              </p>
                                            </div>
                                            <div className="flex items-center gap-2">
                                              <button
                                                className="rounded-xl border border-border bg-surface px-3 py-2 text-xs font-medium text-ink transition hover:bg-surface-strong"
                                                onClick={() => setDeleteIntent(null)}
                                                type="button"
                                              >
                                                <X className="h-4 w-4" />
                                              </button>
                                              <button
                                                className="rounded-xl bg-danger px-3 py-2 text-xs font-medium text-white transition disabled:opacity-50"
                                                disabled={drawerDeleteMutation.isPending}
                                                onClick={() => runDelete("drawer", drawer.id, deleteIntent.force)}
                                                type="button"
                                              >
                                                {deleteIntent.force ? "Schublade endgültig löschen" : "Löschen bestätigen"}
                                              </button>
                                            </div>
                                          </div>
                                        ) : null}
                                        <div className="space-y-3 rounded-xl border border-border bg-surface p-4">
                                          <div className="grid gap-3 xl:grid-cols-[minmax(120px,160px)_48px_40px_88px_40px_108px] xl:items-center">
                                            <input
                                              className={inputClassName}
                                              onChange={(event) => setDrawerEdits((current) => ({ ...current, [drawer.id]: { ...drawerEdit, code: event.target.value } }))}
                                              placeholder="01"
                                              value={drawerEdit.code}
                                            />
                                            <button
                                              aria-label="Schublade speichern"
                                              className="inline-flex h-[46px] w-[48px] items-center justify-center rounded-xl border border-border bg-surface-strong text-ink transition hover:border-accent/45 hover:text-accent disabled:opacity-50"
                                              disabled={updateDrawerMutation.isPending}
                                              onClick={() =>
                                                updateDrawerMutation.mutate({
                                                  id: drawer.id,
                                                  payload: { code: drawerEdit.code }
                                                })
                                              }
                                              type="button"
                                            >
                                              <Save className="h-4 w-4" />
                                            </button>
                                            <button
                                              aria-label="Fachanzahl reduzieren"
                                              className="h-[46px] w-[40px] rounded-xl border border-border bg-surface-strong text-sm font-medium text-ink transition hover:border-accent/45 hover:text-accent disabled:opacity-50"
                                              disabled={adjustDrawerBinCountMutation.isPending}
                                              onClick={() => applyDrawerBinCount(drawer.id, Number(drawerBinCountEdits[drawer.id] ?? drawer.bins?.length ?? 0) - 1)}
                                              type="button"
                                            >
                                              <Minus className="mx-auto h-4 w-4" />
                                            </button>
                                            <input
                                              className={inputClassName}
                                              inputMode="numeric"
                                              onChange={(event) => setDrawerBinCountEdits((current) => ({ ...current, [drawer.id]: event.target.value }))}
                                              placeholder="0"
                                              value={drawerBinCountEdits[drawer.id] ?? String(drawer.bins?.length ?? 0)}
                                            />
                                            <button
                                              aria-label="Fachanzahl erhöhen"
                                              className="h-[46px] w-[40px] rounded-xl border border-border bg-surface-strong text-sm font-medium text-ink transition hover:border-accent/45 hover:text-accent disabled:opacity-50"
                                              disabled={adjustDrawerBinCountMutation.isPending}
                                              onClick={() => applyDrawerBinCount(drawer.id, Number(drawerBinCountEdits[drawer.id] ?? drawer.bins?.length ?? 0) + 1)}
                                              type="button"
                                            >
                                              <Plus className="mx-auto h-4 w-4" />
                                            </button>
                                            <button
                                              className="h-[46px] rounded-xl border border-border bg-surface-strong px-3 text-sm font-medium text-ink transition hover:border-accent/45 hover:text-accent disabled:opacity-50"
                                              disabled={adjustDrawerBinCountMutation.isPending}
                                              onClick={() => applyDrawerBinCount(drawer.id, Number(drawerBinCountEdits[drawer.id] ?? drawer.bins?.length ?? 0))}
                                              type="button"
                                            >
                                              Anwenden
                                            </button>
                                          </div>
                                          <div className="flex min-h-[32px] items-center justify-between gap-3">
                                            <div className="flex flex-wrap gap-2">
                                              {drawer.bins?.length ? (
                                                drawer.bins?.map((bin) => (
                                                  <span className="rounded-lg border border-border bg-surface-strong px-3 py-1.5 text-xs font-medium text-ink" key={bin.id}>
                                                    {shelf.code}-{drawer.code}.{bin.code}
                                                  </span>
                                                ))
                                              ) : (
                                                <span className="text-xs text-ink/56">Keine Fächer</span>
                                              )}
                                            </div>
                                            <span className="shrink-0 text-xs text-ink/56">0-3 typisch, offen nach oben</span>
                                          </div>
                                        </div>
                                      </>
                                    ) : null}
                                  </div>
                                );
                              })}
                                </div>
                              ) : null}
                            </>
                          ) : null}
                        </div>
                      );
                    })}
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
