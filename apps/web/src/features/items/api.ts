import { apiFetch, uploadFetch } from "@/lib/api";
import { ItemDetail, ItemMeta } from "@/features/items/types";

export async function fetchItems(params?: { q?: string; category_id?: string; manufacturer?: string; limit?: number; offset?: number }) {
  return apiFetch<ItemDetail[]>("/api/v1/items", { searchParams: params });
}

export async function fetchMeta() {
  return apiFetch<ItemMeta>("/api/v1/meta");
}

export async function fetchItem(id: string) {
  return apiFetch<ItemDetail>(`/api/v1/items/${id}`);
}

export async function createItem(payload: Record<string, unknown>) {
  return apiFetch<ItemDetail>("/api/v1/items", { method: "POST", body: JSON.stringify(payload) });
}

export async function updateItem(id: string, payload: Record<string, unknown>) {
  return apiFetch<ItemDetail>(`/api/v1/items/${id}`, { method: "PATCH", body: JSON.stringify(payload) });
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

export async function uploadItemImage(id: string, file: File) {
  const formData = new FormData();
  formData.append("file", file);
  return uploadFetch(`/api/v1/items/${id}/images`, formData);
}

export async function countItemFromImage(id: string, file: File) {
  const formData = new FormData();
  formData.append("file", file);
  return uploadFetch(`/api/v1/items/${id}/ai-count`, formData);
}
