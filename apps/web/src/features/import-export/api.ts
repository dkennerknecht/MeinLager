import { apiFetch, uploadFetch } from "@/lib/api";
import { BrotherPtouchLabelScope, CsvValidationResult, ExportRunResponse } from "@/features/import-export/types";

export async function validateImport(file: File) {
  const formData = new FormData();
  formData.append("file", file);
  return uploadFetch<CsvValidationResult>("/api/v1/import/items/csv/validate", formData);
}

export async function uploadImportRun(file: File) {
  const formData = new FormData();
  formData.append("file", file);
  return uploadFetch<{ id: string; status: string; summary_json?: Record<string, unknown> }>("/api/v1/import/items/csv", formData);
}

export async function applyImportRun(runId: string) {
  return apiFetch<{ id: string; status: string; summary_json?: Record<string, unknown> }>(`/api/v1/import/items/csv/apply/${runId}`, {
    method: "POST"
  });
}

export async function exportBrotherPtouchLabels(payload: {
  web_origin: string;
  scope: BrotherPtouchLabelScope;
  location_ids?: string[];
  shelf_ids?: string[];
  drawer_ids?: string[];
}) {
  return apiFetch<ExportRunResponse>("/api/v1/export/labels/brother-p-touch/csv", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
