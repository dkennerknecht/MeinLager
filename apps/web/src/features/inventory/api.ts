import { apiFetch } from "@/lib/api";
import { InventoryFinalizeResponse, InventorySession } from "@/features/inventory/types";
import type { AiCountRun } from "@/features/ai/types";

export function fetchInventorySessions() {
  return apiFetch<InventorySession[]>("/api/v1/inventory/sessions");
}

export function fetchInventorySession(id: string) {
  return apiFetch<InventorySession>(`/api/v1/inventory/sessions/${id}`);
}

export function createInventorySession(payload: { name: string; scope_type?: string; scope_ref_id?: string }) {
  return apiFetch<InventorySession>("/api/v1/inventory/sessions", { method: "POST", body: JSON.stringify(payload) });
}

export function addInventoryRows(sessionId: string, payload: Array<{ item_id: string; note?: string }>) {
  return apiFetch<InventorySession>(`/api/v1/inventory/sessions/${sessionId}/rows`, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function updateInventoryRow(rowId: string, payload: { counted_stock?: number; note?: string; status?: string }) {
  return apiFetch(`/api/v1/inventory/rows/${rowId}`, { method: "PATCH", body: JSON.stringify(payload) });
}

export function finalizeInventorySession(sessionId: string) {
  return apiFetch<InventoryFinalizeResponse>(`/api/v1/inventory/sessions/${sessionId}/finalize`, { method: "POST" });
}

export function countInventoryRowFromImage(rowId: string, file: File, options?: { provider?: "openai" | "opencv" | "count_ml" }) {
  const formData = new FormData();
  formData.append("file", file);
  return apiFetch<AiCountRun>(`/api/v1/inventory/rows/${rowId}/ai-count`, {
    method: "POST",
    body: formData,
    headers: {},
    searchParams: { provider: options?.provider }
  });
}

export function applyInventoryRowAiCountRun(rowId: string, runId: string, checkedCount: number) {
  return apiFetch<InventorySession["rows"][number]>(`/api/v1/inventory/rows/${rowId}/ai-count-runs/${runId}/apply`, {
    method: "POST", body: JSON.stringify({ checked_count: checkedCount }),
  });
}
