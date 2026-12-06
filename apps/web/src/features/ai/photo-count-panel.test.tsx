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

test("only the manually verified matching count can be applied", async () => {
  const apply = renderCount({ id: "run", status: "COMPLETED", result_count: 4, can_apply: true });
  const input = await screen.findByRole("textbox", { name: "Selbst gezählte Anzahl" });
  const save = screen.getByRole("button", { name: "Geprüfte Anzahl übernehmen" });
  expect(save).toBeDisabled();
  fireEvent.change(input, { target: { value: "33" } });
  expect(save).toBeDisabled();
  fireEvent.change(input, { target: { value: "4" } });
  fireEvent.click(save);
  await waitFor(() => expect(apply).toHaveBeenCalledWith("run", 4));
});

test("uncertain results never show a booking action", async () => {
  renderCount({ id: "run", status: "COMPLETED", result_count: null, can_apply: false });
  expect(await screen.findByText(/Keine eindeutige Anzahl erkannt/)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Geprüfte Anzahl übernehmen" })).toBeNull();
});
