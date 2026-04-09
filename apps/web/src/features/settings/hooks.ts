"use client";

import { useQuery } from "@tanstack/react-query";

import { fetchUserProfile, fetchUserSettings } from "@/features/settings/api";

export function useUserSettings(enabled = true) {
  return useQuery({
    queryKey: ["user-settings"],
    queryFn: fetchUserSettings,
    retry: false,
    enabled
  });
}

export function useUserProfile(enabled = true) {
  return useQuery({
    queryKey: ["user-profile"],
    queryFn: fetchUserProfile,
    retry: false,
    enabled
  });
}
