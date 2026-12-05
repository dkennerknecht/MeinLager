import React from "react";
import { beforeEach, expect, test, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

import StoragePage from "@/app/storage/page";

type TestRoleName = "VIEWER" | "EDITOR" | "ADMINISTRATOR";
type TestShelf = {
  id: string;
  code: string;
  label: string;
  layout_blocks?: Array<{ rows: number; columns: number; position: number }>;
  drawers: Array<unknown>;
  items: Array<unknown>;
};

type TestStorageOverviewData = {
  locations: Array<{
    id: string;
    name: string;
    code: string;
    shelves: TestShelf[];
  }>;
};

const sessionState = vi.hoisted(() => ({
  session: {
    user: { id: "user-1", email: "admin@example.com", is_active: true, must_change_password: false },
    roles: [{ id: "role-1", name: "ADMINISTRATOR" as TestRoleName }]
  }
}));
const storageOverviewState = vi.hoisted(() => ({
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
            label: "KTM-FA",
            layout_blocks: [],
            drawers: [],
            items: []
          }
        ]
      }
    ]
  } as TestStorageOverviewData
}));

vi.mock("@/components/ui/session-provider", () => ({
  useSession: () => sessionState
}));

vi.mock("@/features/storage/hooks", () => ({
  useStorageOverview: () => ({
    data: storageOverviewState.data
  })
}));

beforeEach(() => {
  cleanup();
  sessionState.session = {
    user: { id: "user-1", email: "admin@example.com", is_active: true, must_change_password: false },
    roles: [{ id: "role-1", name: "ADMINISTRATOR" }]
  };
  storageOverviewState.data = {
    locations: [
      {
        id: "loc-1",
        name: "Büro",
        code: "BU",
        shelves: [
          {
            id: "shelf-1",
            code: "FA",
            label: "KTM-FA",
            layout_blocks: [],
            drawers: [],
            items: []
          }
        ]
      }
    ]
  };
});

test("Storage page shows manage link for admins", () => {
  render(<StoragePage />);
  expect(screen.getByRole("link", { name: "Lagerstruktur verwalten" })).toBeInTheDocument();
});

test("Storage page hides manage link for viewers", () => {
  sessionState.session = {
    user: { id: "user-2", email: "viewer@example.com", is_active: true, must_change_password: false },
    roles: [{ id: "role-2", name: "VIEWER" }]
  };
  render(<StoragePage />);
  expect(screen.queryByRole("link", { name: "Lagerstruktur verwalten" })).not.toBeInTheDocument();
});

test("Storage page sorts shelves by shelf code in hierarchy", () => {
  storageOverviewState.data = {
    locations: [
      {
        id: "loc-1",
        name: "Büro",
        code: "BU",
        shelves: [
          { id: "shelf-hb", code: "HB", label: "KTM-HB", layout_blocks: [], drawers: [], items: [] },
          { id: "shelf-fa", code: "FA", label: "KTM-FA", layout_blocks: [], drawers: [], items: [] },
          { id: "shelf-ga", code: "GA", label: "KTM-GA", layout_blocks: [], drawers: [], items: [] }
        ]
      }
    ]
  };

  const { container } = render(<StoragePage />);
  const shelfLinks = Array.from(container.querySelectorAll('a[href^="/storage/shelves/"]')).map((link) => link.getAttribute("href"));

  expect(shelfLinks).toEqual(["/storage/shelves/shelf-fa", "/storage/shelves/shelf-ga", "/storage/shelves/shelf-hb"]);
});

test("Storage page groups shelves by prefix and shows group link for layout groups", () => {
  storageOverviewState.data = {
    locations: [
      {
        id: "loc-1",
        name: "Büro",
        code: "BU",
        shelves: [
          { id: "shelf-fa", code: "FA", label: "KTM-FA", layout_blocks: [{ rows: 1, columns: 1, position: 0 }], drawers: [], items: [] },
          { id: "shelf-fb", code: "FB", label: "KTM-FB", layout_blocks: [{ rows: 1, columns: 1, position: 0 }], drawers: [], items: [] },
          { id: "shelf-ga", code: "GA", label: "KTM-GA", layout_blocks: [], drawers: [], items: [] }
        ]
      }
    ]
  };

  render(<StoragePage />);

  expect(screen.getByText("Gruppe F")).toBeInTheDocument();
  expect(screen.getByText("Gruppe G")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Gruppeninhalt öffnen" })).toHaveAttribute("href", "/storage/locations/loc-1?group=F");
});
