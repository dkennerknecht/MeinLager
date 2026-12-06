import type { ApiSchema } from "@meinlager/types";
import { apiFetch, uploadFetch } from "@/lib/api";

export type CaptureTarget = ApiSchema<"CaptureTargetResponse">;
export type CaptureDraft = ApiSchema<"CaptureDraftResponse">;
export type CaptureEntry = ApiSchema<"CaptureEntry">;
export const capturePageSize = 30;

export function captureHref(kind: CaptureTarget["kind"], id: string, binId?: string) {
  const path = `/capture/${kind}/${encodeURIComponent(id)}`;
  return binId ? `${path}?bin=${encodeURIComponent(binId)}` : path;
}

export function fetchCaptureTarget(kind: CaptureTarget["kind"], id: string) {
  return apiFetch<CaptureTarget>(`/api/v1/capture/targets/${kind}/${encodeURIComponent(id)}`);
}

export function fetchCaptureDrafts(offset = 0) {
  return apiFetch<ApiSchema<"CaptureDraftPage">>("/api/v1/capture/drafts", { searchParams: { offset } });
}

export function saveCaptureDraft(input: { id: string; target: CaptureTarget; file: File; analyze: boolean }) {
  const data = new FormData();
  data.append("draft_id", input.id);
  data.append("target_kind", input.target.kind);
  data.append("target_id", input.target.id);
  data.append("analyze", String(input.analyze));
  data.append("photo", input.file);
  return uploadFetch<CaptureDraft>("/api/v1/capture/drafts", data);
}

export function saveCaptureDetail(input: { draftId: string; photoId: string; file: File }) {
  const data = new FormData();
  data.append("photo_id", input.photoId);
  data.append("photo", input.file);
  return uploadFetch<CaptureDraft>(`/api/v1/capture/drafts/${input.draftId}/details`, data);
}

export function fetchCaptureDraft(id: string) {
  return apiFetch<CaptureDraft>(`/api/v1/capture/drafts/${id}`);
}

export function saveCaptureEntry(id: string, entry: CaptureEntry) {
  return apiFetch<CaptureDraft>(`/api/v1/capture/drafts/${id}/entry`, { method: "PUT", body: JSON.stringify(entry) });
}

export function countCapturePhoto(id: string, file: File, itemName: string) {
  const data = new FormData();
  data.append("photo", file);
  if (itemName) data.append("item_name", itemName);
  return uploadFetch<ApiSchema<"CaptureCountResponse">>(`/api/v1/capture/drafts/${id}/count`, data);
}

export function publishCaptureDraft(id: string, entry: ApiSchema<"CapturePublishRequest">) {
  return apiFetch<ApiSchema<"CapturePublishedResponse">>(`/api/v1/capture/drafts/${id}/publish`, {
    method: "POST",
    body: JSON.stringify(entry),
  });
}

export function discardCaptureDraft(id: string) {
  return apiFetch<ApiSchema<"CaptureDiscardedResponse">>(`/api/v1/capture/drafts/${id}`, { method: "DELETE" });
}
