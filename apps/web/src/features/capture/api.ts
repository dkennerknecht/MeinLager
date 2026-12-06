import type { ApiSchema } from "@meinlager/types";
import { apiFetch, uploadFetch } from "@/lib/api";

export type CaptureTarget = ApiSchema<"CaptureTargetResponse">;
export type CaptureDraft = ApiSchema<"CaptureDraftResponse">;
export const capturePageSize = 30;

export function captureHref(kind: CaptureTarget["kind"], id: string) {
  return `/capture/${kind}/${encodeURIComponent(id)}`;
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

export function publishCaptureDraft(id: string, title: string, description?: string) {
  return apiFetch<ApiSchema<"CapturePublishedResponse">>(`/api/v1/capture/drafts/${id}/publish`, {
    method: "POST",
    body: JSON.stringify({ title, description }),
  });
}

export function discardCaptureDraft(id: string) {
  return apiFetch<ApiSchema<"CaptureDiscardedResponse">>(`/api/v1/capture/drafts/${id}`, { method: "DELETE" });
}
