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
