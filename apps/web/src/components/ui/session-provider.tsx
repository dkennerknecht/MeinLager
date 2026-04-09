"use client";

import { createContext, ReactNode, useContext, useMemo } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { login as loginRequest, logout as logoutRequest } from "@/features/auth/api";
import { useSessionQuery } from "@/features/auth/hooks";
import type { LoginPayload, SessionState } from "@/features/auth/types";

type SessionContextValue = {
  session: SessionState | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (payload: LoginPayload) => Promise<SessionState>;
  logout: () => Promise<void>;
};

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const sessionQuery = useSessionQuery();

  const loginMutation = useMutation({
    mutationFn: loginRequest,
    onSuccess: (session) => {
      queryClient.setQueryData(["session"], session);
    }
  });

  const logoutMutation = useMutation({
    mutationFn: logoutRequest,
    onSuccess: async () => {
      queryClient.setQueryData(["session"], null);
      queryClient.setQueryData(["user-settings"], null);
      await queryClient.invalidateQueries({ queryKey: ["session"] });
    }
  });

  const value = useMemo<SessionContextValue>(
    () => ({
      session: sessionQuery.data ?? null,
      isAuthenticated: Boolean(sessionQuery.data?.user),
      isLoading: sessionQuery.isLoading || loginMutation.isPending || logoutMutation.isPending,
      login: async (payload) => loginMutation.mutateAsync(payload),
      logout: async () => {
        await logoutMutation.mutateAsync();
      }
    }),
    [loginMutation, logoutMutation, sessionQuery.data, sessionQuery.isLoading]
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const context = useContext(SessionContext);
  if (!context) {
    throw new Error("useSession must be used within SessionProvider.");
  }
  return context;
}
