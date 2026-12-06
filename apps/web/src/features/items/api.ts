import { apiFetch, uploadFetch } from "@/lib/api";
import type { ItemDashboardSummary, ItemDetail, ItemHistoryEntry, ItemListParams, ItemMeta, ItemAiCountApplyResult, ItemPage, ItemQuickFilter } from "@/features/items/types";
import type { AiCountRun } from "@/features/ai/types";

export async function fetchItems(params?: ItemListParams) {
  return apiFetch<ItemDetail[]>("/api/v1/items", { searchParams: params });
}

export function fetchItemPage(params: ItemListParams & { filter?: ItemQuickFilter }, signal?: AbortSignal) {
  return apiFetch<ItemPage>("/api/v1/items/page", { searchParams: params, signal });
}

export function fetchItemDashboardSummary(signal?: AbortSignal) {
  return apiFetch<ItemDashboardSummary>("/api/v1/items/dashboard-summary", { signal });
}

export async function fetchMeta() {
  return apiFetch<ItemMeta>("/api/v1/meta");
}

export async function fetchManufacturerSuggestions(query: string) {
  return apiFetch<Array<{ value: string }>>("/api/v1/suggestions/manufacturers", { searchParams: { q: query } });
}

export async function fetchItem(id: string) {
  return apiFetch<ItemDetail>(`/api/v1/items/${id}`);
}

export async function fetchItemHistory(id: string) {
  return apiFetch<ItemHistoryEntry[]>(`/api/v1/items/${id}/history`);
}

export async function createItem(payload: Record<string, unknown>) {
  return apiFetch<ItemDetail>("/api/v1/items", { method: "POST", body: JSON.stringify(payload) });
}

export async function updateItem(id: string, payload: Record<string, unknown>) {
  return apiFetch<ItemDetail>(`/api/v1/items/${id}`, { method: "PATCH", body: JSON.stringify(payload) });
}

export async function bulkUpdateItems(payload: {
  item_ids: string[];
  manufacturer?: string;
  category_id?: string;
  item_type_id?: string;
  unit?: string;
  minimum_stock?: number;
}) {
  return apiFetch<ItemDetail[]>("/api/v1/items/bulk/update", { method: "POST", body: JSON.stringify(payload) });
}

export async function bulkDeleteItems(itemIds: string[]) {
  return apiFetch<{ count: number }>("/api/v1/items/bulk/delete", { method: "POST", body: JSON.stringify({ item_ids: itemIds }) });
}

export async function createMovement(id: string, payload: { quantity: number; movement_type: string; reason: string }) {
  return apiFetch(`/api/v1/items/${id}/movements`, { method: "POST", body: JSON.stringify(payload) });
}

export async function createReservation(
  id: string,
  payload: { quantity: number; target_label: string; note?: string; target_type?: string }
) {
  return apiFetch(`/api/v1/items/${id}/reservations`, { method: "POST", body: JSON.stringify(payload) });
}

export async function updateItemAttributes(id: string, payload: Array<Record<string, unknown>>) {
  return apiFetch(`/api/v1/items/${id}/attributes`, { method: "PUT", body: JSON.stringify(payload) });
}

export async function uploadItemImages(id: string, files: File[]) {
  const formData = new FormData();
  files.forEach((file) => {
    formData.append("files", file);
  });
  return uploadFetch(`/api/v1/items/${id}/images`, formData);
}

export async function reorderItemImages(id: string, imageIds: string[]) {
  return apiFetch(`/api/v1/items/${id}/images/order`, { method: "PATCH", body: JSON.stringify({ image_ids: imageIds }) });
}

export async function countItemFromImage(id: string, file: File, options?: { provider?: "openai" | "opencv" | "count_ml" }) {
  const formData = new FormData();
  formData.append("file", file);
  return apiFetch<AiCountRun>(`/api/v1/items/${id}/ai-count`, {
    method: "POST",
    body: formData,
    headers: {},
    searchParams: { provider: options?.provider }
  });
}

export async function applyItemAiCountRun(id: string, runId: string, checkedCount: number) {
  return apiFetch<ItemAiCountApplyResult>(`/api/v1/items/${id}/ai-count-runs/${runId}/apply`, {
    method: "POST", body: JSON.stringify({ checked_count: checkedCount }),
  });
}
