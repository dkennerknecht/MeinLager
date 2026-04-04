import { uploadFetch } from "@/lib/api";
import { AiCountRun } from "@/features/ai/types";

export async function countFromImage(file: File) {
  const formData = new FormData();
  formData.append("file", file);
  return uploadFetch<AiCountRun>("/api/v1/ai/count-from-image", formData);
}
