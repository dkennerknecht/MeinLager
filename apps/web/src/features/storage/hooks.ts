"use client";

import { useQuery } from "@tanstack/react-query";

import { fetchDrawer, fetchShelf, fetchStorageOverview } from "@/features/storage/api";

export const useStorageOverview = () => useQuery({ queryKey: ["storage-overview"], queryFn: fetchStorageOverview });
export const useShelf = (id: string) => useQuery({ queryKey: ["shelf", id], queryFn: () => fetchShelf(id), enabled: Boolean(id) });
export const useDrawer = (id: string) => useQuery({ queryKey: ["drawer", id], queryFn: () => fetchDrawer(id), enabled: Boolean(id) });
