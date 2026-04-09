import { apiFetch } from "@/lib/api";

export const fetchAttributeSets = () => apiFetch("/api/v1/attribute-sets");

export const createAttributeSet = (payload: Record<string, unknown>) =>
  apiFetch("/api/v1/attribute-sets", { method: "POST", body: JSON.stringify(payload) });

export const addAttributeToSet = (setId: string, payload: Record<string, unknown>) =>
  apiFetch(`/api/v1/attribute-sets/${setId}/attributes`, { method: "POST", body: JSON.stringify(payload) });

export const assignAttributeSet = (setId: string, payload: Record<string, unknown>) =>
  apiFetch(`/api/v1/attribute-sets/${setId}/assignments`, { method: "POST", body: JSON.stringify(payload) });

export const updateAttribute = (attributeId: string, payload: Record<string, unknown>) =>
  apiFetch(`/api/v1/attributes/${attributeId}`, { method: "PATCH", body: JSON.stringify(payload) });
