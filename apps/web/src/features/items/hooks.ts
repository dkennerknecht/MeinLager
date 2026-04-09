"use client";

import { useQuery } from "@tanstack/react-query";

import { fetchItem, fetchItemHistory, fetchItems, fetchManufacturerSuggestions, fetchMeta } from "@/features/items/api";

export function useItems(
  params?: { q?: string; category_id?: string; manufacturer?: string; limit?: number; offset?: number },
  options?: { enabled?: boolean }
) {
  return useQuery({ queryKey: ["items", params ?? {}], queryFn: () => fetchItems(params), enabled: options?.enabled ?? true });
}

export function useItem(id: string) {
  return useQuery({ queryKey: ["item", id], queryFn: () => fetchItem(id), enabled: Boolean(id) });
}

export function useItemHistory(id: string) {
  return useQuery({ queryKey: ["item-history", id], queryFn: () => fetchItemHistory(id), enabled: Boolean(id) });
}

export function useMeta() {
  return useQuery({ queryKey: ["meta"], queryFn: fetchMeta });
}

export function useManufacturerSuggestions(query: string) {
  return useQuery({
    queryKey: ["manufacturer-suggestions", query],
    queryFn: () => fetchManufacturerSuggestions(query),
    enabled: query.trim().length > 0
  });
}
