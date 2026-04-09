"use client";

import { useEffect, useMemo, useState } from "react";

import { useMutation } from "@tanstack/react-query";
import { AlertTriangle, Download, FileSpreadsheet, Tags, Upload } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DataRow } from "@/components/ui/data-row";
import { AnchoredErrorNotice } from "@/components/ui/anchored-error-notice";
import { useI18n } from "@/components/ui/i18n-provider";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatCard } from "@/components/ui/stat-card";
import { UploadDropzone } from "@/components/ui/upload-dropzone";
import { applyImportRun, exportBrotherPtouchLabels, uploadImportRun, validateImport } from "@/features/import-export/api";
import { BrotherPtouchLabelScope, CsvValidationResult, ExportRunResponse } from "@/features/import-export/types";
import { useStorageOverview } from "@/features/storage/hooks";
import { getApiUrl } from "@/lib/env";

type StorageOverview = {
  locations?: Array<{
    id: string;
    name: string;
    code?: string | null;
    shelves?: Array<{
      id: string;
      code?: string | null;
      label?: string | null;
      drawers?: Array<{ id: string; code?: string | null }>;
    }>;
  }>;
};

type ExportOption = {
  id: string;
  label: string;
  location_id?: string;
  shelf_id?: string;
};

export default function ImportPage() {
  const { t } = useI18n();
  const [result, setResult] = useState<CsvValidationResult | null>(null);
  const [runId, setRunId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [labelScope, setLabelScope] = useState<BrotherPtouchLabelScope>("ALL");
  const [selectedLabelIds, setSelectedLabelIds] = useState<string[]>([]);
  const [locationFilterId, setLocationFilterId] = useState<string>("ALL");
  const [shelfFilterId, setShelfFilterId] = useState<string>("ALL");
  const [labelExport, setLabelExport] = useState<ExportRunResponse | null>(null);
  const { data: storageOverview } = useStorageOverview();
  const overview = storageOverview as StorageOverview | undefined;

  const startCsvDownload = (storedFilePath: string | null | undefined) => {
    if (!storedFilePath) {
      return;
    }
    const link = document.createElement("a");
    link.href = getApiUrl(`/uploads/${storedFilePath}`);
    link.download = "";
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const allLabelOptions = useMemo<ExportOption[]>(() => {
    const locations = overview?.locations ?? [];
    if (labelScope === "LOCATIONS") {
      return locations.map((location) => ({
        id: location.id,
        label: `${location.code || location.name} · ${location.name}`,
        location_id: location.id,
      }));
    }
    if (labelScope === "SHELVES") {
      return locations.flatMap((location) =>
        (location.shelves ?? []).map((shelf) => ({
          id: shelf.id,
          label: `${location.code || location.name} / ${shelf.code || "-"}${shelf.label ? ` · ${shelf.label}` : ""}`,
          location_id: location.id,
        }))
      );
    }
    if (labelScope === "DRAWERS") {
      return locations.flatMap((location) =>
        (location.shelves ?? []).flatMap((shelf) =>
          (shelf.drawers ?? []).map((drawer) => ({
            id: drawer.id,
            label: `${location.code || location.name} / ${shelf.code || "-"}-${drawer.code || "-"}`,
            location_id: location.id,
            shelf_id: shelf.id,
          }))
        )
      );
    }
    return [];
  }, [labelScope, overview?.locations]);

  const locationFilterOptions = useMemo(
    () =>
      (overview?.locations ?? []).map((location) => ({
        id: location.id,
        label: `${location.code || location.name} · ${location.name}`,
      })),
    [overview?.locations]
  );

  const shelfFilterOptions = useMemo(() => {
    return (overview?.locations ?? []).flatMap((location) =>
      (location.shelves ?? [])
        .filter(() => locationFilterId === "ALL" || location.id === locationFilterId)
        .map((shelf) => ({
          id: shelf.id,
          label: `${location.code || location.name} / ${shelf.code || "-"}${shelf.label ? ` · ${shelf.label}` : ""}`,
        }))
    );
  }, [locationFilterId, overview?.locations]);

  const filteredLabelOptions = useMemo(() => {
    if (labelScope === "SHELVES") {
      return allLabelOptions.filter((option) => locationFilterId === "ALL" || option.location_id === locationFilterId);
    }
    if (labelScope === "DRAWERS") {
      return allLabelOptions.filter(
        (option) => (locationFilterId === "ALL" || option.location_id === locationFilterId) && (shelfFilterId === "ALL" || option.shelf_id === shelfFilterId)
      );
    }
    return allLabelOptions;
  }, [allLabelOptions, labelScope, locationFilterId, shelfFilterId]);

  const allLabelIds = useMemo(() => allLabelOptions.map((option) => option.id), [allLabelOptions]);
  const filteredLabelIds = useMemo(() => filteredLabelOptions.map((option) => option.id), [filteredLabelOptions]);
  const allLabelIdsSet = useMemo(() => new Set(allLabelIds), [allLabelIds]);
  const normalizedSelectedLabelIds = useMemo(
    () => selectedLabelIds.filter((labelId) => allLabelIdsSet.has(labelId)),
    [allLabelIdsSet, selectedLabelIds]
  );
  const selectedLabelIdsSet = useMemo(() => new Set(normalizedSelectedLabelIds), [normalizedSelectedLabelIds]);

  useEffect(() => {
    if (labelScope === "ALL") {
      setSelectedLabelIds([]);
      return;
    }
    setSelectedLabelIds(allLabelIds);
  }, [allLabelIds, labelScope]);

  useEffect(() => {
    if (labelScope !== "DRAWERS" || shelfFilterId === "ALL") {
      return;
    }
    if (!shelfFilterOptions.some((shelf) => shelf.id === shelfFilterId)) {
      setShelfFilterId("ALL");
    }
  }, [labelScope, shelfFilterId, shelfFilterOptions]);

  const applyMutation = useMutation({
    mutationFn: (id: string) => applyImportRun(id),
    onSuccess: () => {
      setStatusMessage(t("import.status.importApplied"));
      setErrorMessage(null);
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });
  const labelExportMutation = useMutation({
    mutationFn: () => {
      const payload = {
        web_origin: window.location.origin,
        scope: labelScope,
        location_ids: labelScope === "LOCATIONS" ? normalizedSelectedLabelIds : [],
        shelf_ids: labelScope === "SHELVES" ? normalizedSelectedLabelIds : [],
        drawer_ids: labelScope === "DRAWERS" ? normalizedSelectedLabelIds : [],
      };
      return exportBrotherPtouchLabels(payload);
    },
    onSuccess: (response) => {
      setLabelExport(response);
      setStatusMessage(`${response.summary_json?.rows ?? 0} ${t("import.status.labelsGenerated")}`);
      setErrorMessage(null);
      startCsvDownload(response.stored_file_path);
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  const toggleLabelSelection = (id: string) => {
    setSelectedLabelIds((current) => (current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id]));
  };

  const changeLabelScope = (scope: BrotherPtouchLabelScope) => {
    setLabelScope(scope);
    setLocationFilterId("ALL");
    setShelfFilterId("ALL");
    setLabelExport(null);
  };

  const selectAllLabels = () => setSelectedLabelIds(allLabelIds);
  const clearLabelSelection = () => setSelectedLabelIds([]);
  const selectFilteredLabelsOnly = () => setSelectedLabelIds(filteredLabelIds);

  const headerMeta = [
    t("import.meta.importCsv"),
    t("import.meta.exportLabels"),
    ...(result ? [`${result.summary.rows ?? 0} ${t("import.meta.importRows")}`, `${result.issues.length} ${t("import.meta.hints")}`] : []),
    ...(labelExport ? [`${labelExport.summary_json?.rows ?? 0} ${t("import.meta.labelRows")}`] : []),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("import.page.title")}
        subtitle={t("import.page.subtitle")}
        description={t("import.page.description")}
        meta={headerMeta}
      />
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard icon={Upload} label={t("import.stat.upload")} tone="accent" value={runId ? t("import.stat.captured") : t("import.stat.open")} />
        <StatCard icon={FileSpreadsheet} label={t("import.stat.validation")} tone={result?.is_valid ? "success" : result ? "warning" : "default"} value={result ? (result.is_valid ? t("import.stat.valid") : t("import.stat.invalid")) : t("import.stat.waiting")} />
        <StatCard icon={AlertTriangle} label={t("import.stat.issues")} value={result?.issues.length ?? 0} />
      </div>
      <div className="space-y-4">
        <div className="rounded-2xl border border-border bg-surface px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-ink/48">{t("import.section.import")}</p>
          <h2 className="mt-1 text-lg font-semibold text-ink">{t("import.section.importTitle")}</h2>
        </div>
        <SectionCard icon={Upload} title={t("import.section.importSource")}>
          <UploadDropzone
            label={t("import.dropzone.csvSelect")}
            onFile={async (file) => {
              try {
                const validation = await validateImport(file);
                const run = await uploadImportRun(file);
                setResult(validation);
                setRunId(run.id);
                setStatusMessage(validation.is_valid ? t("import.status.csvValidatedSaved") : t("import.status.csvValidationErrors"));
                setErrorMessage(null);
              } catch (error) {
                setErrorMessage(error instanceof Error ? error.message : t("import.status.importFailed"));
              }
            }}
          />
        </SectionCard>
      </div>
      {statusMessage ? <p className="rounded-xl border border-success/35 bg-success-soft px-4 py-3 text-sm text-success">{statusMessage}</p> : null}
      {result ? (
        <SectionCard icon={FileSpreadsheet} title={t("import.section.validation")}>
          <div className="space-y-3">
            <DataRow description={`${t("import.validation.rows")}: ${String(result.summary.rows ?? "-")}`} meta={`${result.issues.length} ${t("import.meta.hints")}`} title={result.is_valid ? t("import.validation.valid") : t("import.validation.invalid")} />
            {result.issues.map((issue, index) => (
              <DataRow
                description={issue.message}
                key={`${issue.row}-${issue.field}-${index}`}
                meta={`${t("import.validation.field")} ${issue.field}`}
                title={`${t("import.validation.row")} ${issue.row}`}
              />
            ))}
          </div>
          <Button className="mt-2" disabled={!result.is_valid || !runId || applyMutation.isPending} onClick={() => runId && applyMutation.mutate(runId)} type="button">
            {applyMutation.isPending ? t("import.button.importRunning") : t("import.button.applyImport")}
          </Button>
        </SectionCard>
      ) : null}
      <div className="space-y-4">
        <div className="rounded-2xl border border-border bg-surface px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-ink/48">{t("import.section.export")}</p>
          <h2 className="mt-1 text-lg font-semibold text-ink">{t("import.section.exportTitle")}</h2>
        </div>
        <SectionCard icon={Tags} title={t("import.section.exportBrother")}>
          <div className="grid gap-4 xl:grid-cols-[280px_1fr]">
            <div className="space-y-3">
              <label className="space-y-1.5">
                <span className="text-xs font-medium uppercase tracking-[0.18em] text-ink/48">{t("import.label.selectionMode")}</span>
                <select
                  className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-hidden transition focus:border-accent/45 focus:bg-surface-strong"
                  onChange={(event) => changeLabelScope(event.target.value as BrotherPtouchLabelScope)}
                  value={labelScope}
                >
                  <option value="ALL">{t("import.scope.all")}</option>
                  <option value="LOCATIONS">{t("import.scope.locations")}</option>
                  <option value="SHELVES">{t("import.scope.shelves")}</option>
                  <option value="DRAWERS">{t("import.scope.drawers")}</option>
                </select>
              </label>
              <Button
                disabled={labelExportMutation.isPending || (labelScope !== "ALL" && !normalizedSelectedLabelIds.length)}
                onClick={() => labelExportMutation.mutate()}
                type="button"
              >
                <Download className="h-4 w-4" />
                {labelExportMutation.isPending ? t("import.button.exportRunning") : t("import.button.exportCsv")}
              </Button>
              {labelScope !== "ALL" ? (
                <p className="text-xs text-ink/64">{normalizedSelectedLabelIds.length} {t("import.selection.of")} {allLabelIds.length} {t("import.selection.countSuffix")}</p>
              ) : null}
              {labelScope === "SHELVES" || labelScope === "DRAWERS" ? (
                <label className="space-y-1.5">
                  <span className="text-xs font-medium uppercase tracking-[0.18em] text-ink/48">{t("import.filter.location")}</span>
                  <select
                    className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-hidden transition focus:border-accent/45 focus:bg-surface-strong"
                    onChange={(event) => setLocationFilterId(event.target.value)}
                    value={locationFilterId}
                  >
                    <option value="ALL">{t("import.option.allLocations")}</option>
                    {locationFilterOptions.map((location) => (
                      <option key={location.id} value={location.id}>
                        {location.label}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              {labelScope === "DRAWERS" ? (
                <label className="space-y-1.5">
                  <span className="text-xs font-medium uppercase tracking-[0.18em] text-ink/48">{t("import.filter.shelf")}</span>
                  <select
                    className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-hidden transition focus:border-accent/45 focus:bg-surface-strong"
                    onChange={(event) => setShelfFilterId(event.target.value)}
                    value={shelfFilterId}
                  >
                    <option value="ALL">{t("import.option.allShelves")}</option>
                    {shelfFilterOptions.map((shelf) => (
                      <option key={shelf.id} value={shelf.id}>
                        {shelf.label}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              {labelScope !== "ALL" ? (
                <div className="grid gap-2">
                  <Button className="border border-border bg-surface text-ink/82 hover:bg-surface" onClick={selectFilteredLabelsOnly} type="button">
                    {t("import.button.selectVisible")}
                  </Button>
                  <Button className="border border-border bg-surface text-ink/82 hover:bg-surface" onClick={selectAllLabels} type="button">
                    {t("import.button.selectAll")}
                  </Button>
                  <Button className="border border-border bg-surface text-ink/82 hover:bg-surface" onClick={clearLabelSelection} type="button">
                    {t("import.button.selectNone")}
                  </Button>
                </div>
              ) : null}
            </div>
            <div className="rounded-xl border border-border bg-surface-strong p-4">
              {labelScope === "ALL" ? (
                <p className="text-sm text-ink/64">{t("import.info.exportAll")}</p>
              ) : (
                <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                  {filteredLabelOptions.map((option) => (
                    <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-border bg-surface px-3 py-2 text-sm text-ink transition hover:border-accent/35" key={option.id}>
                      <input checked={selectedLabelIdsSet.has(option.id)} onChange={() => toggleLabelSelection(option.id)} type="checkbox" />
                      <span className="min-w-0 truncate">{option.label}</span>
                    </label>
                  ))}
                  {!filteredLabelOptions.length ? <p className="text-sm text-ink/64">{t("import.info.noObjects")}</p> : null}
                </div>
              )}
            </div>
          </div>
        </SectionCard>
      </div>
      <AnchoredErrorNotice message={errorMessage} />
    </div>
  );
}
