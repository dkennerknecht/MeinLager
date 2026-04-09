"use client";

import { useQuery } from "@tanstack/react-query";

import { fetchSession } from "@/features/auth/api";
import { ApiRequestError } from "@/lib/api";

export function useSessionQuery() {
  return useQuery({
    queryKey: ["session"],
    queryFn: async () => {
      try {
        return await fetchSession();
      } catch (error) {
        if (error instanceof ApiRequestError && error.status === 401) {
          return null;
        }
        throw error;
      }
    },
    retry: false,
    staleTime: 60_000
  });
}
