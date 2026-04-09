import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, test, vi } from "vitest";

import ItemsPage from "@/app/items/page";

const mockUseItems = vi.fn();
const mockUseMeta = vi.fn();
type TestRoleName = "VIEWER" | "EDITOR" | "ADMINISTRATOR";
const sessionState = vi.hoisted(() => ({
  session: {
    user: { id: "user-1", email: "admin@example.com", is_active: true, must_change_password: false },
    roles: [{ id: "role-1", name: "ADMINISTRATOR" as TestRoleName }]
  }
}));

vi.mock("@/features/items/hooks", () => ({
  useItems: () => mockUseItems(),
  useMeta: () => mockUseMeta()
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams()
}));

vi.mock("@/components/ui/session-provider", () => ({
  useSession: () => sessionState
}));

function renderWithQueryClient(ui: React.ReactElement) {
  const queryClient = new QueryClient();
  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  cleanup();
  sessionState.session = {
    user: { id: "user-1", email: "admin@example.com", is_active: true, must_change_password: false },
    roles: [{ id: "role-1", name: "ADMINISTRATOR" }]
  };
  mockUseItems.mockReturnValue({ data: [], isLoading: false, error: null });
  mockUseMeta.mockReturnValue({ data: { categories: [] } });
});

test("Items page shows empty state", () => {
  renderWithQueryClient(<ItemsPage />);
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

  renderWithQueryClient(<ItemsPage />);
  expect(screen.getByText("Warnartikel")).toBeInTheDocument();
  expect(screen.getByText("Low Stock")).toBeInTheDocument();
  expect(screen.getByText("Pflichtattribute fehlen")).toBeInTheDocument();
});

test("Items page hides item-create actions for read-only users", () => {
  sessionState.session = {
    user: { id: "user-2", email: "reader@example.com", is_active: true, must_change_password: false },
    roles: [{ id: "role-2", name: "VIEWER" }]
  };
  renderWithQueryClient(<ItemsPage />);

  expect(screen.queryAllByRole("link", { name: "Neuer Artikel" })).toHaveLength(0);
  expect(screen.queryAllByRole("link", { name: "Artikel anlegen" })).toHaveLength(0);
});
