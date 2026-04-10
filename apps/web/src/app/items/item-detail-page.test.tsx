import React from "react";
import { render, screen } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

import ItemDetailPage from "@/app/items/[id]/page";
import { ApiRequestError } from "@/lib/api";

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "item-1" })
}));

vi.mock("@tanstack/react-query", async () => {
  const actual = await vi.importActual<typeof import("@tanstack/react-query")>("@tanstack/react-query");
  return {
    ...actual,
    useQueryClient: () => ({ invalidateQueries: vi.fn() }),
    useQuery: () => ({ data: [] }),
    useMutation: ({ mutationFn }: { mutationFn: (...args: unknown[]) => unknown }) => ({
      mutate: (...args: unknown[]) => mutationFn(...args),
      isPending: false
    })
  };
});

const useItemMock = vi.hoisted(() => vi.fn());
const useSessionMock = vi.hoisted(() => vi.fn());

vi.mock("@/components/ui/session-provider", () => ({
  useSession: () => useSessionMock()
}));

vi.mock("@/features/items/hooks", () => ({
  useItem: (...args: unknown[]) => useItemMock(...args),
  useMeta: () => ({
    data: {
      categories: [{ id: "cat-1", name: "Elektronik", icon_name: "Boxes" }],
      item_types: [{ id: "type-1", name: "Messgerät", icon_name: "Package" }]
    }
  }),
  useItemHistory: () => ({ data: [], isLoading: false })
}));

beforeEach(() => {
  useSessionMock.mockReturnValue({
    session: {
      user: { id: "user-1", email: "editor@example.com", must_change_password: false },
      roles: [{ id: "role-editor", name: "EDITOR" }]
    }
  });
  useItemMock.mockReturnValue({
    data: {
      id: "item-1",
      name: "Messgerät",
      manufacturer: "Acme",
      description: "Digitales Messgerät",
      unit: "pcs",
      minimum_stock: 2,
      category_id: "cat-1",
      item_type_id: "type-1",
      current_stock: 1,
      reserved_stock: 0,
      available_stock: 1,
      storage: {
        location: { id: "loc-1", code: "L1", name: "Lager 1" },
        shelf: { id: "shelf-1", code: "S1" },
        drawer: { id: "drawer-1", code: "D1" },
        bin: { id: "bin-1", code: "B1" }
      },
      reservations: [],
      attribute_values: [],
      missing_required_attributes: ["voltage"],
      images: []
    },
    isLoading: false,
    error: null
  });
});

test("Item detail page renders dense workbench sections", () => {
  render(<ItemDetailPage />);
  expect(screen.getByText("Überblick")).toBeInTheDocument();
  expect(screen.getByText("Bestandslage")).toBeInTheDocument();
  expect(screen.getByText("Aktive Reservierungen")).toBeInTheDocument();
  expect(screen.getByText("Verlauf")).toBeInTheDocument();
  expect(screen.getByText("KI-Zählvorschlag per Foto")).toBeInTheDocument();
  expect(screen.getByText(/Pflichtattribute fehlen/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Artikel bearbeiten" })).toBeInTheDocument();
});

test("Item detail page renders a not-found panel for missing items", () => {
  useItemMock.mockReturnValue({
    data: undefined,
    isLoading: false,
    error: new ApiRequestError("Endpoint nicht verfügbar.", 404)
  });

  render(<ItemDetailPage />);

  expect(screen.getByText("Artikel nicht gefunden")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Zur Artikelliste" })).toBeInTheDocument();
});
