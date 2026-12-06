import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, test, vi } from "vitest";

import { PhotoCountPanel } from "./photo-count-panel";
import type { AiCountRun } from "./types";

function renderCount(result: AiCountRun) {
  const count = vi.fn().mockResolvedValue(result);
  const apply = vi.fn().mockResolvedValue(undefined);
  const client = new QueryClient();
  render(<QueryClientProvider client={client}><PhotoCountPanel apply={apply} count={count} /></QueryClientProvider>);
  fireEvent.change(screen.getByLabelText("Originalfoto für Zählvorschlag auswählen"), {
    target: { files: [new File(["photo"], "count.jpg", { type: "image/jpeg" })] },
  });
  return apply;
}

test("the displayed count can be applied with one click and no typing", async () => {
  const apply = renderCount({ id: "run", status: "COMPLETED", result_count: 4, can_apply: true });
  const save = await screen.findByRole("button", { name: "KI-Vorschlag übernehmen (4)" });
  expect(save).toBeEnabled();
  expect(apply).not.toHaveBeenCalled();
  fireEvent.click(save);
  await waitFor(() => expect(apply).toHaveBeenCalledWith("run", 4));
  expect(await screen.findByText("KI-Vorschlag übernommen.")).toBeInTheDocument();
});

test("uncertain results never show a booking action", async () => {
  renderCount({ id: "run", status: "COMPLETED", result_count: null, can_apply: false });
  expect(await screen.findByText(/Keine eindeutige Anzahl erkannt/)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /KI-Vorschlag übernehmen/ })).toBeNull();
});

test("a legacy or experimental count still cannot be applied", async () => {
  const apply = renderCount({ id: "old-run", status: "COMPLETED", result_count: 33, can_apply: false });
  expect(await screen.findByText("Vorschlag: 33")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /KI-Vorschlag übernehmen/ })).toBeNull();
  expect(apply).not.toHaveBeenCalled();
});
