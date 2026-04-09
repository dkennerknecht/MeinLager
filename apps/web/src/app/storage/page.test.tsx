import React from "react";
import { beforeEach, expect, test, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

import StoragePage from "@/app/storage/page";

type TestRoleName = "VIEWER" | "EDITOR" | "ADMINISTRATOR";
const sessionState = vi.hoisted(() => ({
  session: {
    user: { id: "user-1", email: "admin@example.com", is_active: true, must_change_password: false },
    roles: [{ id: "role-1", name: "ADMINISTRATOR" as TestRoleName }]
  }
}));

vi.mock("@/components/ui/session-provider", () => ({
  useSession: () => sessionState
}));

vi.mock("@/features/storage/hooks", () => ({
  useStorageOverview: () => ({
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
              drawers: [],
              items: []
            }
          ]
        }
      ]
    }
  })
}));

beforeEach(() => {
  cleanup();
  sessionState.session = {
    user: { id: "user-1", email: "admin@example.com", is_active: true, must_change_password: false },
    roles: [{ id: "role-1", name: "ADMINISTRATOR" }]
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
