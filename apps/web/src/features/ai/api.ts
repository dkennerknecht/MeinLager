import { apiFetch } from "@/lib/api";
import { AiCountRun } from "@/features/ai/types";

export async function countFromImage(file: File, options?: { provider?: "openai" | "opencv" | "count_ml" }) {
  const formData = new FormData();
  formData.append("file", file);
  return apiFetch<AiCountRun>("/api/v1/ai/count-from-image", {
    method: "POST",
    body: formData,
    headers: {},
    searchParams: { provider: options?.provider }
  });
}
