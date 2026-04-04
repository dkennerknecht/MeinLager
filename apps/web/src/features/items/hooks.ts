"use client";

import { useQuery } from "@tanstack/react-query";

import { fetchItem, fetchItems, fetchMeta } from "@/features/items/api";

export function useItems() {
  return useQuery({ queryKey: ["items"], queryFn: fetchItems });
}

export function useItem(id: string) {
  return useQuery({ queryKey: ["item", id], queryFn: () => fetchItem(id), enabled: Boolean(id) });
}

export function useMeta() {
  return useQuery({ queryKey: ["meta"], queryFn: fetchMeta });
}
