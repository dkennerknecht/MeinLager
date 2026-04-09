import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

import ImportPage from "@/app/import/page";
import { QueryProvider } from "@/components/ui/query-provider";

const mockUseStorageOverview = vi.fn();

vi.mock("@/features/storage/hooks", () => ({
  useStorageOverview: () => mockUseStorageOverview()
}));

beforeEach(() => {
  cleanup();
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

test("Import page shows validation summary title after render shell", () => {
  render(
    <QueryProvider>
      <ImportPage />
    </QueryProvider>
  );
  expect(screen.getByText("Import/Export")).toBeInTheDocument();
  expect(screen.getByText("CSV Artikelimport")).toBeInTheDocument();
  expect(screen.getByText("Brother P-touch Label-Export")).toBeInTheDocument();
});

test("Label export defaults to all selected and supports shelf filter bulk selection", () => {
  render(
    <QueryProvider>
      <ImportPage />
    </QueryProvider>
  );

  const scopeSelect = screen.getByLabelText("Auswahlmodus");
  fireEvent.change(scopeSelect, { target: { value: "DRAWERS" } });

  expect(screen.getByText("4 von 4 markiert")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Keine Auswahl" }));
  expect(screen.getByText("0 von 4 markiert")).toBeInTheDocument();

  fireEvent.change(screen.getByLabelText("Filter Regal"), { target: { value: "shelf-1" } });
  fireEvent.click(screen.getByRole("button", { name: "Nur sichtbare markieren" }));

  expect(screen.getByText("2 von 4 markiert")).toBeInTheDocument();
});
