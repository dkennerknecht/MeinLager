import { apiFetch } from "@/lib/api";

export const fetchCustomFields = () => apiFetch("/api/v1/custom-fields");

export const createCustomField = (payload: Record<string, unknown>) =>
  apiFetch("/api/v1/custom-fields", { method: "POST", body: JSON.stringify(payload) });
