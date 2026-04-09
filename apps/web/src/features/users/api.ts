import { apiFetch } from "@/lib/api";
import type { AdminUser, AdminUserCreatePayload, AdminUserPasswordResetPayload, AdminUserUpdatePayload } from "@/features/users/types";

export function fetchAdminUsers() {
  return apiFetch<AdminUser[]>("/api/v1/admin/users");
}

export function createAdminUser(payload: AdminUserCreatePayload) {
  return apiFetch<AdminUser>("/api/v1/admin/users", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function updateAdminUser(id: string, payload: AdminUserUpdatePayload) {
  return apiFetch<AdminUser>(`/api/v1/admin/users/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload)
  });
}

export function activateAdminUser(id: string) {
  return apiFetch<AdminUser>(`/api/v1/admin/users/${id}/activate`, {
    method: "POST"
  });
}

export function deactivateAdminUser(id: string) {
  return apiFetch<AdminUser>(`/api/v1/admin/users/${id}/deactivate`, {
    method: "POST"
  });
}

export function resetAdminUserPassword(id: string, payload: AdminUserPasswordResetPayload) {
  return apiFetch<AdminUser>(`/api/v1/admin/users/${id}/password`, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}
