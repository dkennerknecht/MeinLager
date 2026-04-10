import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import AdminAiTrainingPage from "@/app/admin/ai-training/page";

vi.mock("@/features/ai-training/hooks", () => ({
  useAdminAiTrainingSamples: () => ({
    data: [
      { id: "sample-1", count: 22, image_path: "ai-training/sample-1.png", created_at: "2026-04-10T10:00:00Z" },
      { id: "sample-2", count: 24, image_path: "ai-training/sample-2.png", created_at: "2026-04-10T10:01:00Z" },
    ],
  }),
  useAdminAiTrainingRuns: () => ({
    data: [
      {
        id: "run-1",
        status: "SUCCESS",
        gate_exact_min: 0.95,
        gate_passed: true,
        promoted: true,
        created_at: "2026-04-10T10:05:00Z",
        summary_json: { stage: "COMPLETED", best: { image_size: 192, k: 1 }, metrics: { test: { exact_match_rate: 0.97 } } },
      },
    ],
  }),
  useAdminAiTrainingRun: () => ({
    data: {
      id: "run-1",
      status: "SUCCESS",
      gate_exact_min: 0.95,
      gate_passed: true,
      promoted: true,
      created_at: "2026-04-10T10:05:00Z",
      summary_json: { stage: "COMPLETED", best: { image_size: 192, k: 1 }, metrics: { test: { exact_match_rate: 0.97 } } },
    },
  }),
}));

test("Admin AI training page renders upload, run controls and history", () => {
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <AdminAiTrainingPage />
    </QueryClientProvider>,
  );

  expect(screen.getByRole("heading", { name: "Count-ML Training" })).toBeInTheDocument();
  expect(screen.getByText("Samples erfassen")).toBeInTheDocument();
  expect(screen.getByText("Run-History")).toBeInTheDocument();
  expect(screen.getAllByRole("button", { name: /Training starten/i }).length).toBeGreaterThan(0);
});
