import { apiFetch } from "@/lib/api";
import { UserProfile, UserSettings } from "@/features/settings/types";

export async function fetchUserSettings() {
  return apiFetch<UserSettings>("/api/v1/users/me/settings");
}

export async function updateUserSettings(payload: UserSettings) {
  return apiFetch<UserSettings>("/api/v1/users/me/settings", {
    method: "PUT",
    body: JSON.stringify(payload)
  });
}

export async function fetchUserProfile() {
  return apiFetch<UserProfile>("/api/v1/users/me/profile");
}

export async function updatePassword(payload: { current_password: string; new_password: string }) {
  return apiFetch<UserProfile>("/api/v1/users/me/password", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export async function uploadUserAvatar(file: File) {
  const formData = new FormData();
  formData.append("file", file);
  return apiFetch<UserProfile>("/api/v1/users/me/avatar", {
    method: "POST",
    body: formData
  });
}
