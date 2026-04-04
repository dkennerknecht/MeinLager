import React from "react";
import { render, screen } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

import ItemsPage from "@/app/items/page";

const mockUseItems = vi.fn();
const mockUseMeta = vi.fn();

vi.mock("@/features/items/hooks", () => ({
  useItems: () => mockUseItems(),
  useMeta: () => mockUseMeta()
}));

beforeEach(() => {
  mockUseItems.mockReturnValue({ data: [], isLoading: false, error: null });
  mockUseMeta.mockReturnValue({ data: { categories: [] } });
});

test("Items page shows empty state", () => {
  render(<ItemsPage />);
  expect(screen.getByText("Keine Artikel vorhanden")).toBeInTheDocument();
});

test("Items page shows low stock and missing attribute markers", () => {
  mockUseItems.mockReturnValue({
    data: [
      {
        id: "item-1",
        name: "Warnartikel",
        manufacturer: "Acme",
        unit: "pcs",
        current_stock: 1,
        reserved_stock: 1,
        available_stock: 0,
        minimum_stock: 2,
        category_id: "cat-1",
        storage: { location: { code: "L1", name: "Lager 1" } },
        missing_required_attributes: ["voltage"]
      }
    ],
    isLoading: false,
    error: null
  });
  mockUseMeta.mockReturnValue({ data: { categories: [{ id: "cat-1", name: "Elektronik", icon_name: "Boxes" }] } });

  render(<ItemsPage />);
  expect(screen.getByText("Warnartikel")).toBeInTheDocument();
  expect(screen.getByText("Low Stock")).toBeInTheDocument();
  expect(screen.getByText("Pflichtattribute fehlen")).toBeInTheDocument();
});
