"use client";

import { useQuery } from "@tanstack/react-query";

import { fetchItem, fetchItemDashboardSummary, fetchItemHistory, fetchItemPage, fetchItems, fetchManufacturerSuggestions, fetchMeta } from "@/features/items/api";
import type { ItemListParams, ItemQuickFilter } from "@/features/items/types";

export function useItems(
  params?: ItemListParams,
  options?: { enabled?: boolean }
) {
  return useQuery({ queryKey: ["items", params ?? {}], queryFn: () => fetchItems(params), enabled: options?.enabled ?? true });
}

export function useItemPage(params: ItemListParams & { filter?: ItemQuickFilter }) {
  return useQuery({ queryKey: ["items", "page", params], queryFn: ({ signal }) => fetchItemPage(params, signal) });
}

export function useItemDashboardSummary() {
  return useQuery({ queryKey: ["items", "dashboard-summary"], queryFn: ({ signal }) => fetchItemDashboardSummary(signal) });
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
