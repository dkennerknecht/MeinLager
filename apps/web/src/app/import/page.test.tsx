import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import ImportPage from "@/app/import/page";

const mockUseStorageOverview = vi.fn();
const mockExport = vi.fn();
let queryClient: QueryClient;

vi.mock("@/features/storage/hooks", () => ({
  useStorageOverview: () => mockUseStorageOverview()
}));

vi.mock("@/features/import-export/api", () => ({
  applyImportRun: vi.fn(),
  exportBrotherPtouchLabels: (...args: unknown[]) => mockExport(...args),
  uploadImportRun: vi.fn(),
  validateImport: vi.fn()
}));

beforeEach(() => {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  mockUseStorageOverview.mockReturnValue({
    data: {
      locations: [
        {
          id: "loc-1",
          name: "Büro",
          code: "BU",
          shelves: [
            {
              id: "shelf-1",
              code: "FA",
              drawers: [
                { id: "drawer-1", code: "01" },
                { id: "drawer-2", code: "02" }
              ]
            },
            {
              id: "shelf-2",
              code: "FB",
              drawers: [
                { id: "drawer-3", code: "01" },
                { id: "drawer-4", code: "02" }
              ]
            }
          ]
        }
      ]
    }
  });
});

afterEach(() => {
  cleanup();
  queryClient.clear();
});

function renderImportPage() {
  render(
    <QueryClientProvider client={queryClient}>
      <ImportPage />
    </QueryClientProvider>
  );
}

test("Import page shows validation summary title after render shell", () => {
  renderImportPage();
  expect(screen.getByText("Import/Export")).toBeInTheDocument();
  expect(screen.getByText("CSV Artikelimport")).toBeInTheDocument();
  expect(screen.getByText("Brother P-touch Label-Export")).toBeInTheDocument();
});

test("Label export defaults to all selected and supports shelf filter bulk selection", () => {
  renderImportPage();

  const scopeSelect = screen.getByLabelText("Auswahlmodus");
  fireEvent.change(scopeSelect, { target: { value: "DRAWERS" } });

  expect(screen.getByText("4 von 4 markiert")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Keine Auswahl" }));
  expect(screen.getByText("0 von 4 markiert")).toBeInTheDocument();

  fireEvent.change(screen.getByLabelText("Filter Regal"), { target: { value: "shelf-1" } });
  fireEvent.click(screen.getByRole("button", { name: "Nur sichtbare markieren" }));

  expect(screen.getByText("2 von 4 markiert")).toBeInTheDocument();
});

test("Label export downloads via the authenticated run URL", async () => {
  mockExport.mockResolvedValue({
    id: "run-123",
    stored_file_path: "exports/internal-file.csv",
    summary_json: { rows: 4 }
  });
  const clickDownload = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  try {
    renderImportPage();
    fireEvent.click(screen.getByRole("button", { name: "CSV exportieren" }));
    await waitFor(() => expect(clickDownload).toHaveBeenCalledOnce());
    const [download] = clickDownload.mock.instances;
    expect(new URL((download as HTMLAnchorElement).href).pathname).toBe("/api/v1/export/runs/run-123/download");
  } finally {
    clickDownload.mockRestore();
  }
});
