import { apiFetch } from "@/lib/api";
import type { LoginPayload, SessionState } from "@/features/auth/types";

export async function fetchSession() {
  return apiFetch<SessionState>("/api/v1/auth/session");
}

export async function login(payload: LoginPayload) {
  return apiFetch<SessionState>("/api/v1/auth/login", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export async function logout() {
  return apiFetch<{ ok: boolean }>("/api/v1/auth/logout", {
    method: "POST"
  });
}
