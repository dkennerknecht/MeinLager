"use client";

import { useQuery } from "@tanstack/react-query";

import { fetchItem, fetchItems, fetchMeta } from "@/features/items/api";

export function useItems(params?: { q?: string; category_id?: string; manufacturer?: string; limit?: number; offset?: number }) {
  return useQuery({ queryKey: ["items", params ?? {}], queryFn: () => fetchItems(params) });
}

export function useItem(id: string) {
  return useQuery({ queryKey: ["item", id], queryFn: () => fetchItem(id), enabled: Boolean(id) });
}

export function useMeta() {
  return useQuery({ queryKey: ["meta"], queryFn: fetchMeta });
}
