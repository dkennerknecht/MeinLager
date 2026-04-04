import { apiFetch } from "@/lib/api";

export function fetchReservations(itemId: string) {
  return apiFetch(`/api/v1/items/${itemId}/reservations`);
}
