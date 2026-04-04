"use client";

import { useQuery } from "@tanstack/react-query";

import { fetchInventorySession, fetchInventorySessions } from "@/features/inventory/api";

export const useInventorySessions = () => useQuery({ queryKey: ["inventory-sessions"], queryFn: fetchInventorySessions });
export const useInventorySession = (id: string) =>
  useQuery({ queryKey: ["inventory-session", id], queryFn: () => fetchInventorySession(id), enabled: Boolean(id) });
