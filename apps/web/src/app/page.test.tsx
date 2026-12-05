import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

import HomePage from "@/app/page";

type TestRoleName = "VIEWER" | "EDITOR" | "ADMINISTRATOR";
const sessionState = vi.hoisted(() => ({
  session: {
    user: { id: "user-1", email: "admin@example.com", is_active: true, must_change_password: false },
    roles: [{ id: "role-1", name: "ADMINISTRATOR" as TestRoleName }]
  }
}));

const mockSummary = vi.fn();
const mockInventories = vi.fn();

vi.mock("@/features/items/hooks", () => ({
  useItemDashboardSummary: () => mockSummary()
}));
vi.mock("@/features/inventory/hooks", () => ({
  useInventorySessions: () => mockInventories()
}));

vi.mock("@/components/ui/session-provider", () => ({
  useSession: () => sessionState
}));

beforeEach(() => {
  cleanup();
  mockSummary.mockReturnValue({
    data: {
      item_count: 142,
      low_stock_count: 12,
      missing_attributes_count: 6,
      stock_by_unit: [{ unit: "pcs", current_stock: 20.25, reserved_stock: 1.5 }, { unit: "set", current_stock: 3, reserved_stock: 0 }],
      recent_items: [
        {
          id: "item-1",
          name: "Low Stock Item",
          manufacturer: "Acme",
          unit: "pcs",
          current_stock: 0,
          reserved_stock: 0,
          available_stock: 0,
          minimum_stock: 0,
          missing_required_attributes: ["voltage"]
        }
      ]
    }
  });
  mockInventories.mockReturnValue({
    data: [
      { id: "inv-1", name: "April", status: "REVIEW", rows: [{ id: "row-1", status: "COUNTED" }] },
      { id: "inv-2", name: "März", status: "FINALIZED", rows: [] }
    ]
  });
  sessionState.session = {
    user: { id: "user-1", email: "admin@example.com", is_active: true, must_change_password: false },
    roles: [{ id: "role-1", name: "ADMINISTRATOR" }]
  };
});

test("Dashboard shows quick actions and warning areas", () => {
  render(<HomePage />);
  expect(screen.getByText("Schnellaktionen")).toBeInTheDocument();
  expect(screen.getByText("Hinweise")).toBeInTheDocument();
  expect(screen.getAllByText("Low Stock").length).toBeGreaterThan(0);
  expect(screen.getByText("Pflichtattribute")).toBeInTheDocument();
  expect(screen.getByText("Attribut-Sets steuern")).toBeInTheDocument();
  expect(screen.getByText("142 Artikel")).toBeInTheDocument();
  expect(screen.getByText("12 Treffer")).toBeInTheDocument();
  expect(screen.getByText("6 Artikel")).toBeInTheDocument();
  expect(screen.getByText("1 offene Inventuren")).toBeInTheDocument();
  expect(within(screen.getByRole("link", { name: "Bestand anzeigen" })).getByText("20,25 pcs")).toBeInTheDocument();
  expect(screen.getByText("3 set")).toBeInTheDocument();
  expect(screen.getByText("1,5 pcs")).toBeInTheDocument();
  expect(screen.queryByText("März")).not.toBeInTheDocument();
});

test("Dashboard loading does not advertise zero counts or empty states", () => {
  mockSummary.mockReturnValue({});
  mockInventories.mockReturnValue({});
  render(<HomePage />);
  expect(screen.getByText("Lade Artikelübersicht …")).toBeInTheDocument();
  expect(screen.getByText("Lade Inventuren …")).toBeInTheDocument();
  expect(screen.queryByText("0 Artikel")).not.toBeInTheDocument();
  expect(screen.queryByText("Stabil")).not.toBeInTheDocument();
  expect(screen.queryByText("Keine offenen Inventuren")).not.toBeInTheDocument();
});

test("Dashboard fails each query independently and can retry", () => {
  const refetch = vi.fn();
  mockSummary.mockReturnValue({ isError: true, data: { item_count: 999 }, refetch });
  render(<HomePage />);
  expect(screen.getByRole("alert")).toHaveTextContent("Die Artikelübersicht konnte nicht geladen werden.");
  expect(screen.queryByText("999 Artikel")).not.toBeInTheDocument();
  expect(screen.queryByText("Komplett")).not.toBeInTheDocument();
  expect(screen.getByText("1 offene Inventuren")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Artikelübersicht erneut laden" }));
  expect(refetch).toHaveBeenCalledOnce();
});

test("Dashboard shows genuine zero counts but not a false inventory empty state on error", () => {
  mockSummary.mockReturnValue({ data: {
    item_count: 0, low_stock_count: 0, missing_attributes_count: 0, stock_by_unit: [], recent_items: []
  } });
  mockInventories.mockReturnValue({ isError: true });
  render(<HomePage />);
  expect(screen.getByRole("alert")).toHaveTextContent("Die Inventuren konnten nicht geladen werden.");
  expect(screen.getAllByText("0 Artikel")).toHaveLength(2);
  expect(screen.getByText("Stabil")).toBeInTheDocument();
  expect(screen.queryByText("Keine offenen Inventuren")).not.toBeInTheDocument();
});

test("Dashboard hides links the viewer cannot access", () => {
  sessionState.session = {
    user: { id: "user-2", email: "viewer@example.com", is_active: true, must_change_password: false },
    roles: [{ id: "role-2", name: "VIEWER" }]
  };
  render(<HomePage />);
  expect(screen.queryByText("Attribut-Sets steuern")).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Neuer Artikel" })).not.toBeInTheDocument();
  expect(screen.queryByText("Artikel erfassen")).not.toBeInTheDocument();
});
