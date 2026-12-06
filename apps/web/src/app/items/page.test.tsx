import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, test, vi } from "vitest";

import ItemsPage from "@/app/items/page";

const mockUseItemPage = vi.fn();
const mockUseMeta = vi.fn();
let params = "";
type TestRoleName = "VIEWER" | "EDITOR" | "ADMINISTRATOR";
const sessionState = vi.hoisted(() => ({
  session: {
    user: { id: "user-1", email: "admin@example.com", is_active: true, must_change_password: false },
    roles: [{ id: "role-1", name: "ADMINISTRATOR" as TestRoleName }]
  }
}));

vi.mock("@/features/items/hooks", () => ({
  useItemPage: (options: unknown) => mockUseItemPage(options),
  useMeta: () => mockUseMeta()
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(params)
}));

vi.mock("@/components/ui/session-provider", () => ({
  useSession: () => sessionState
}));

function renderWithQueryClient(ui: React.ReactElement) {
  const queryClient = new QueryClient();
  return render(ui, { wrapper: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider> });
}

beforeEach(() => {
  cleanup();
  params = "";
  mockUseItemPage.mockReset();
  sessionState.session = {
    user: { id: "user-1", email: "admin@example.com", is_active: true, must_change_password: false },
    roles: [{ id: "role-1", name: "ADMINISTRATOR" }]
  };
  mockUseItemPage.mockReturnValue({ data: { items: [], total: 0, limit: 50, offset: 0 }, isLoading: false, error: null });
  mockUseMeta.mockReturnValue({ data: { categories: [] } });
});

test("Items page shows empty state", () => {
  renderWithQueryClient(<ItemsPage />);
  expect(screen.getByText("Keine Artikel vorhanden")).toBeInTheDocument();
});

test("Items page shows low stock and missing attribute markers", () => {
  mockUseItemPage.mockReturnValue({
    data: { items: [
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
    ], total: 1, limit: 50, offset: 0 },
    isLoading: false,
    error: null
  });
  mockUseMeta.mockReturnValue({ data: { categories: [{ id: "cat-1", name: "Elektronik", icon_name: "Boxes" }] } });

  renderWithQueryClient(<ItemsPage />);
  expect(screen.getByText("Warnartikel")).toBeInTheDocument();
  expect(screen.getAllByText("Low Stock").some((node) => node.tagName !== "OPTION")).toBe(true);
  expect(screen.getAllByText("Pflichtattribute fehlen").some((node) => node.tagName !== "OPTION")).toBe(true);
});

test("Items page requests filtered pages and resets the offset when the search, category or URL filter changes", () => {
  params = "filter=reserved";
  mockUseMeta.mockReturnValue({ data: { categories: [{ id: "electrical", name: "Elektronik" }] } });
  mockUseItemPage.mockImplementation(({ offset }) => ({
    data: {
      items: Array.from({ length: offset ? 2 : 50 }, (_, index) => ({
        id: `part-${offset + index}`, name: `Part ${offset + index}`, unit: "pcs", current_stock: 10, reserved_stock: 2, available_stock: 8
      })),
      total: 52,
      limit: 50,
      offset
    }
  }));
  const view = renderWithQueryClient(<ItemsPage />);
  expect(screen.getByText("52 Treffer")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Zurück" })).toBeDisabled();
  expect(mockUseItemPage).toHaveBeenLastCalledWith(expect.objectContaining({ filter: "reserved", limit: 50, offset: 0 }));

  fireEvent.click(screen.getByRole("button", { name: "Weiter" }));
  expect(mockUseItemPage).toHaveBeenLastCalledWith(expect.objectContaining({ filter: "reserved", offset: 50 }));
  expect(screen.getByText("51–52 von 52 Artikeln")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Weiter" })).toBeDisabled();

  fireEvent.change(screen.getByPlaceholderText("Artikel, Artikelnummer oder Hersteller suchen"), { target: { value: "acme" } });
  expect(mockUseItemPage).toHaveBeenLastCalledWith(expect.objectContaining({ q: "acme", offset: 0 }));
  fireEvent.click(screen.getByRole("button", { name: "Weiter" }));
  fireEvent.change(screen.getByLabelText("Kategorie filtern"), { target: { value: "electrical" } });
  expect(mockUseItemPage).toHaveBeenLastCalledWith(expect.objectContaining({ q: "acme", category_id: "electrical", offset: 0 }));
  fireEvent.click(screen.getByRole("button", { name: "Weiter" }));

  params = "filter=incoming";
  view.rerender(<ItemsPage />);
  expect(mockUseItemPage).toHaveBeenLastCalledWith(expect.objectContaining({ filter: "incoming", q: "acme", category_id: "electrical", offset: 0 }));
});

test("Items page leaves a page that no longer exists after the total shrinks", () => {
  let total = 51;
  mockUseItemPage.mockImplementation(({ offset }) => ({
    data: { items: [], total, limit: 50, offset }
  }));
  const view = renderWithQueryClient(<ItemsPage />);
  fireEvent.click(screen.getByRole("button", { name: "Weiter" }));
  expect(mockUseItemPage).toHaveBeenLastCalledWith(expect.objectContaining({ offset: 50 }));
  total = 50;
  view.rerender(<ItemsPage />);
  expect(mockUseItemPage).toHaveBeenLastCalledWith(expect.objectContaining({ offset: 0 }));
  expect(screen.getByText("50 Treffer")).toBeInTheDocument();
});

test("Items page distinguishes loading and errors from empty search results", () => {
  mockUseItemPage.mockReturnValue({ isLoading: true });
  const view = renderWithQueryClient(<ItemsPage />);
  expect(screen.getByRole("status")).toHaveTextContent("Lade Artikel...");
  expect(screen.queryByText("0 Treffer")).not.toBeInTheDocument();
  const refetch = vi.fn();
  mockUseItemPage.mockReturnValue({ error: new Error("offline"), refetch });
  view.rerender(<ItemsPage />);
  expect(screen.getByRole("alert")).toHaveTextContent("Fehler beim Laden der Artikel.");
  expect(screen.queryByText("Keine Artikel vorhanden")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Erneut versuchen" }));
  expect(refetch).toHaveBeenCalledOnce();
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
