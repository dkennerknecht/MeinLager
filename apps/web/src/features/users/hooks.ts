"use client";

import { useQuery } from "@tanstack/react-query";

import { fetchAdminUsers } from "@/features/users/api";

export function useAdminUsers(enabled = true) {
  return useQuery({
    queryKey: ["admin-users"],
    queryFn: fetchAdminUsers,
    enabled,
    retry: false
  });
}
