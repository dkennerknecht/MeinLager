import { apiFetch } from "@/lib/api";
import type {
  AiTrainingRun,
  AiTrainingSample,
  StartAiTrainingRequest,
  StartAiTrainingResponse,
  UploadAiTrainingSamplesResponse,
} from "@/features/ai-training/types";

export function fetchAdminAiTrainingSamples() {
  return apiFetch<AiTrainingSample[]>("/api/v1/admin/ai-training/samples");
}

export function uploadAdminAiTrainingSamples(count: number, files: File[]) {
  const formData = new FormData();
  formData.append("count", String(count));
  files.forEach((file) => formData.append("files", file));
  return apiFetch<UploadAiTrainingSamplesResponse>("/api/v1/admin/ai-training/samples", {
    method: "POST",
    body: formData,
    headers: {},
  });
}

export function fetchAdminAiTrainingRuns() {
  return apiFetch<AiTrainingRun[]>("/api/v1/admin/ai-training/runs");
}

export function fetchAdminAiTrainingRun(runId: string) {
  return apiFetch<AiTrainingRun>(`/api/v1/admin/ai-training/runs/${runId}`);
}

export function startAdminAiTrainingRun(payload: StartAiTrainingRequest) {
  return apiFetch<StartAiTrainingResponse>("/api/v1/admin/ai-training/runs", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
