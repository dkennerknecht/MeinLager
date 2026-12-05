import type { ApiSchema } from "@meinlager/types";
import { apiFetch } from "@/lib/api";

type PhotoEditState = ApiSchema<"ItemImageEditResponse">;

function photoEditPath(itemId: string, imageId: string) {
  return `/api/v1/items/${encodeURIComponent(itemId)}/images/${encodeURIComponent(imageId)}/ai-edit`;
}

export function getPhotoEdit(itemId: string, imageId: string, signal?: AbortSignal) {
  return apiFetch<PhotoEditState>(photoEditPath(itemId, imageId), { signal });
}

export function queuePhotoEdit(itemId: string, imageId: string) {
  return apiFetch<PhotoEditState>(photoEditPath(itemId, imageId), { method: "POST" });
}
