import type { ApiSchema } from "@meinlager/types";
import { apiFetch } from "@/lib/api";

export function fetchStorageOverview() {
  return apiFetch("/api/v1/storage-overview");
}

export function fetchStorageLocation(id: string) {
  return apiFetch(`/api/v1/storage/locations/${id}`);
}

export function fetchAdminStorageOverview() {
  return apiFetch("/api/v1/admin/storage/overview");
}

export function fetchShelf(id: string) {
  return apiFetch(`/api/v1/storage/shelves/${id}`);
}

export function fetchDrawer(id: string) {
  return apiFetch<ApiSchema<"StorageDrawerDetailResponse">>(`/api/v1/storage/drawers/${id}`);
}

export function createLocation(payload: { name: string; code?: string }) {
  return apiFetch("/api/v1/admin/storage/locations", { method: "POST", body: JSON.stringify(payload) });
}

export function updateLocation(id: string, payload: { name: string; code?: string }) {
  return apiFetch(`/api/v1/admin/storage/locations/${id}`, { method: "PATCH", body: JSON.stringify(payload) });
}

export function deleteLocation(id: string, force = false) {
  return apiFetch(`/api/v1/admin/storage/locations/${id}`, { method: "DELETE", searchParams: { force: force ? "true" : undefined } });
}

export function createShelf(payload: { location_id: string; code: string; label?: string; layout_blocks?: Array<{ rows: number; columns: number; position: number }> }) {
  return apiFetch("/api/v1/admin/storage/shelves", { method: "POST", body: JSON.stringify(payload) });
}

export function updateShelf(id: string, payload: { code: string; label?: string; layout_blocks?: Array<{ rows: number; columns: number; position: number }> }) {
  return apiFetch(`/api/v1/admin/storage/shelves/${id}`, { method: "PATCH", body: JSON.stringify(payload) });
}

export function deleteShelf(id: string, force = false) {
  return apiFetch(`/api/v1/admin/storage/shelves/${id}`, { method: "DELETE", searchParams: { force: force ? "true" : undefined } });
}

export function createDrawer(payload: { shelf_id: string; code: string }) {
  return apiFetch("/api/v1/admin/storage/drawers", { method: "POST", body: JSON.stringify(payload) });
}

export function createDrawersBulk(payload: { shelf_id: string; code_range: string }) {
  return apiFetch("/api/v1/admin/storage/drawers/bulk", { method: "POST", body: JSON.stringify(payload) });
}

export function updateDrawer(id: string, payload: { code: string }) {
  return apiFetch(`/api/v1/admin/storage/drawers/${id}`, { method: "PATCH", body: JSON.stringify(payload) });
}

export function deleteDrawer(id: string, force = false) {
  return apiFetch(`/api/v1/admin/storage/drawers/${id}`, { method: "DELETE", searchParams: { force: force ? "true" : undefined } });
}

export function createBin(payload: { shelf_id?: string; drawer_id?: string; code: string }) {
  return apiFetch("/api/v1/admin/storage/bins", { method: "POST", body: JSON.stringify(payload) });
}

export function updateBin(id: string, payload: { code: string }) {
  return apiFetch(`/api/v1/admin/storage/bins/${id}`, { method: "PATCH", body: JSON.stringify(payload) });
}

export function adjustShelfBinCount(id: string, payload: { target_count: number; code_prefix?: string }) {
  return apiFetch<{ count: number }>(`/api/v1/admin/storage/shelves/${id}/bins/adjust`, { method: "POST", body: JSON.stringify(payload) });
}

export function adjustDrawerBinCount(id: string, payload: ApiSchema<"StorageBinCountAdjust">) {
  return apiFetch<{ count: number }>(`/api/v1/admin/storage/drawers/${id}/bins/adjust`, { method: "POST", body: JSON.stringify(payload) });
}
