import React from "react";
import { render, screen } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

import InventoryDetailPage from "@/app/inventory/[id]/page";

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "inventory-1" })
}));

vi.mock("@tanstack/react-query", async () => {
  const actual = await vi.importActual<typeof import("@tanstack/react-query")>("@tanstack/react-query");
  return {
    ...actual,
    useQueryClient: () => ({ invalidateQueries: vi.fn() }),
    useMutation: ({ mutationFn }: { mutationFn: (...args: unknown[]) => unknown }) => ({
      mutate: (...args: unknown[]) => mutationFn(...args),
      isPending: false
    })
  };
});

const useSessionMock = vi.hoisted(() => vi.fn());
const useInventorySessionMock = vi.hoisted(() => vi.fn());

vi.mock("@/components/ui/session-provider", () => ({
  useSession: () => useSessionMock()
}));

vi.mock("@/features/inventory/hooks", () => ({
  useInventorySession: () => useInventorySessionMock()
}));

vi.mock("@/features/items/hooks", () => ({
  useItems: () => ({ data: [] })
}));

beforeEach(() => {
  useSessionMock.mockReturnValue({
    session: {
      user: { id: "user-1", email: "editor@example.com", must_change_password: false },
      roles: [{ id: "role-editor", name: "EDITOR" }]
    }
  });
  useInventorySessionMock.mockReturnValue({
    data: {
      id: "inventory-1",
      name: "April Inventur",
      status: "DRAFT",
      rows: [
        {
          id: "row-1",
          item_id: "item-1",
          item_name: "Messgerät",
          expected_stock: 5,
          counted_stock: null,
          delta: null,
          status: "OPEN",
          note: null
        }
      ]
    },
    isLoading: false,
    error: null
  });
});

test("Inventory detail shows AI controls for editable sessions", () => {
  render(<InventoryDetailPage />);

  expect(screen.getByText("Zählvorschlag per Foto")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Finalisieren" })).toBeInTheDocument();
});

test("Inventory detail shows readonly message for finalized sessions", () => {
  useInventorySessionMock.mockReturnValue({
    data: {
      id: "inventory-1",
      name: "April Inventur",
      status: "FINALIZED",
      rows: [
        {
          id: "row-1",
          item_id: "item-1",
          item_name: "Messgerät",
          expected_stock: 5,
          counted_stock: 5,
          delta: 0,
          status: "REVIEWED",
          note: null
        }
      ]
    },
    isLoading: false,
    error: null
  });

  render(<InventoryDetailPage />);

  expect(screen.getAllByRole("button", { name: "Finalisieren" }).length).toBeGreaterThan(0);
  expect(screen.getByText("Nach der Finalisierung ist die Inventur schreibgeschützt.")).toBeInTheDocument();
});
