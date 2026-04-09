import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import AdminUsersPage from "@/app/admin/users/page";

vi.mock("@/components/ui/session-provider", () => ({
  useSession: () => ({
    session: {
      user: {
        id: "admin-1",
        email: "admin@example.com",
        is_active: true,
        must_change_password: false
      },
      roles: [{ id: "role-1", name: "ADMINISTRATOR" }]
    }
  })
}));

vi.mock("@/features/users/hooks", () => ({
  useAdminUsers: () => ({
    data: [
      {
        id: "user-1",
        email: "writer@example.com",
        is_active: true,
        must_change_password: true,
        role_name: "EDITOR",
        created_at: "2026-04-09T10:00:00Z",
        updated_at: "2026-04-09T10:00:00Z"
      }
    ]
  })
}));

test("Admin users page renders user management overview", () => {
  const queryClient = new QueryClient();

  render(
    <QueryClientProvider client={queryClient}>
      <AdminUsersPage />
    </QueryClientProvider>
  );

  expect(screen.getByRole("heading", { name: "Benutzer" })).toBeInTheDocument();
  expect(screen.getByText("writer@example.com")).toBeInTheDocument();
  expect(screen.getByText("Passwortwechsel offen")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Benutzer anlegen/i })).toBeInTheDocument();
});
