"use client";

import { QueryClient } from "@tanstack/react-query";

import { ApiRequestError } from "@/lib/api";

let client: QueryClient | null = null;

export function getQueryClient() {
  if (!client) {
    client = new QueryClient({
      defaultOptions: {
        queries: {
          retry: (failureCount, error) => {
            if (error instanceof ApiRequestError && error.status === 404) {
              return false;
            }
            return failureCount < 3;
          }
        }
      }
    });
  }
  return client;
}
