import React from "react";
import { render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import HomePage from "@/app/page";

vi.mock("@/features/items/hooks", () => ({
  useItems: () => ({
    data: [
      {
        id: "item-1",
        name: "Low Stock Item",
        manufacturer: "Acme",
        unit: "pcs",
        current_stock: 1,
        reserved_stock: 0,
        available_stock: 1,
        minimum_stock: 2,
        missing_required_attributes: ["voltage"]
      }
    ]
  })
}));

vi.mock("@/features/inventory/hooks", () => ({
  useInventorySessions: () => ({
    data: [{ id: "inv-1", name: "April", status: "REVIEW", rows: [{ id: "row-1", status: "COUNTED" }] }]
  })
}));

test("Dashboard shows quick actions and warning areas", () => {
  render(<HomePage />);
  expect(screen.getByText("Quick Actions")).toBeInTheDocument();
  expect(screen.getByText("Hinweise")).toBeInTheDocument();
  expect(screen.getAllByText("Low Stock").length).toBeGreaterThan(0);
  expect(screen.getByText("Pflichtattribute")).toBeInTheDocument();
});
