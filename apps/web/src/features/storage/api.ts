import { apiFetch } from "@/lib/api";

export function fetchStorageOverview() {
  return apiFetch("/api/v1/storage-overview");
}

export function fetchShelf(id: string) {
  return apiFetch(`/api/v1/storage/shelves/${id}`);
}

export function fetchDrawer(id: string) {
  return apiFetch(`/api/v1/storage/drawers/${id}`);
}

export function createLocation(payload: { name: string; code?: string }) {
  return apiFetch("/api/v1/admin/storage/locations", { method: "POST", body: JSON.stringify(payload) });
}

export function createShelf(payload: { location_id: string; code: string; level_code?: string; row_code?: string }) {
  return apiFetch("/api/v1/admin/storage/shelves", { method: "POST", body: JSON.stringify(payload) });
}

export function createDrawer(payload: { shelf_id: string; code: string; label?: string }) {
  return apiFetch("/api/v1/admin/storage/drawers", { method: "POST", body: JSON.stringify(payload) });
}

export function createBin(payload: { shelf_id?: string; drawer_id?: string; code: string; label?: string }) {
  return apiFetch("/api/v1/admin/storage/bins", { method: "POST", body: JSON.stringify(payload) });
}
