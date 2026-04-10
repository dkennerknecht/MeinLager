"use client";

import { useQuery } from "@tanstack/react-query";

import { fetchAdminAiTrainingRun, fetchAdminAiTrainingRuns, fetchAdminAiTrainingSamples } from "@/features/ai-training/api";
import type { AiTrainingRun } from "@/features/ai-training/types";

function hasRunningRun(runs: AiTrainingRun[] | undefined) {
  return (runs ?? []).some((run) => run.status === "RUNNING" || run.status === "PENDING");
}

function isRunning(run: AiTrainingRun | undefined) {
  return run ? run.status === "RUNNING" || run.status === "PENDING" : false;
}

export function useAdminAiTrainingSamples(enabled = true) {
  return useQuery({
    queryKey: ["admin-ai-training", "samples"],
    queryFn: fetchAdminAiTrainingSamples,
    enabled,
    retry: false,
  });
}

export function useAdminAiTrainingRuns(enabled = true) {
  return useQuery({
    queryKey: ["admin-ai-training", "runs"],
    queryFn: fetchAdminAiTrainingRuns,
    enabled,
    retry: false,
    refetchInterval: (query) => (hasRunningRun(query.state.data) ? 2_000 : false),
  });
}

export function useAdminAiTrainingRun(runId: string | null, enabled = true) {
  return useQuery({
    queryKey: ["admin-ai-training", "run", runId],
    queryFn: () => fetchAdminAiTrainingRun(runId as string),
    enabled: enabled && Boolean(runId),
    retry: false,
    refetchInterval: (query) => (isRunning(query.state.data) ? 2_000 : false),
  });
}
