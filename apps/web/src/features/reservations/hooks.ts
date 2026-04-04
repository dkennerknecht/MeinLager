"use client";

import { useQuery } from "@tanstack/react-query";

import { fetchReservations } from "@/features/reservations/api";

export const useReservations = (itemId: string) =>
  useQuery({ queryKey: ["reservations", itemId], queryFn: () => fetchReservations(itemId), enabled: Boolean(itemId) });
