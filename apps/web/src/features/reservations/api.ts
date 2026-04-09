import { apiFetch } from "@/lib/api";

export function fetchReservations(itemId: string) {
  return apiFetch(`/api/v1/items/${itemId}/reservations`);
}

export function fetchReservationTargetSuggestions(query: string) {
  return apiFetch<Array<{ value: string }>>("/api/v1/suggestions/reservation-targets", { searchParams: { q: query } });
}

export function releaseReservation(reservationId: string) {
  return apiFetch(`/api/v1/reservations/${reservationId}/release`, { method: "POST" });
}

export function cancelReservation(reservationId: string) {
  return apiFetch(`/api/v1/reservations/${reservationId}/cancel`, { method: "POST" });
}
