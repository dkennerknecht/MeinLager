"use client";

import { useQuery } from "@tanstack/react-query";

import { fetchAdminStorageOverview, fetchDrawer, fetchShelf, fetchStorageLocation, fetchStorageOverview } from "@/features/storage/api";

export const useStorageOverview = () => useQuery({ queryKey: ["storage-overview"], queryFn: fetchStorageOverview });
export const useStorageLocation = (id: string) => useQuery({ queryKey: ["storage-location", id], queryFn: () => fetchStorageLocation(id), enabled: Boolean(id) });
export const useAdminStorageOverview = () => useQuery({ queryKey: ["admin-storage-overview"], queryFn: fetchAdminStorageOverview });
export const useShelf = (id: string) => useQuery({ queryKey: ["shelf", id], queryFn: () => fetchShelf(id), enabled: Boolean(id) });
export const useDrawer = (id: string) => useQuery({ queryKey: ["drawer", id], queryFn: () => fetchDrawer(id), enabled: Boolean(id) });
