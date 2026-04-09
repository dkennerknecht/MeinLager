import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

import HomePage from "@/app/page";

type TestRoleName = "VIEWER" | "EDITOR" | "ADMINISTRATOR";
const sessionState = vi.hoisted(() => ({
  session: {
    user: { id: "user-1", email: "admin@example.com", is_active: true, must_change_password: false },
    roles: [{ id: "role-1", name: "ADMINISTRATOR" as TestRoleName }]
  }
}));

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

vi.mock("@/components/ui/session-provider", () => ({
  useSession: () => sessionState
}));

beforeEach(() => {
  cleanup();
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
