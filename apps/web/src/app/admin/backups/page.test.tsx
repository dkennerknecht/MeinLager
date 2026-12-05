import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import AdminBackupsPage from "@/app/admin/backups/page";

vi.mock("@/components/ui/session-provider", () => ({
  useSession: () => ({
    session: {
      user: {
        id: "admin-1",
        email: "admin@example.com",
        is_active: true,
        must_change_password: false,
      },
      roles: [{ id: "role-1", name: "ADMINISTRATOR" }],
    },
  }),
}));

vi.mock("@/features/backups/hooks", () => ({
  useAdminBackups: () => ({
    data: [
      {
        id: "snapshot-1",
        kind: "MANUAL",
        status: "SUCCESS",
        file_path: "2026/04/09/snapshot.tar",
        file_size_bytes: 2048,
        sha256: "abc123",
        created_at: "2026-04-09T10:00:00Z",
        completed_at: "2026-04-09T10:01:00Z",
        created_by_user_id: "admin-1",
        source_snapshot_id: null,
        summary_json: null,
        error_message: null,
      },
    ],
  }),
}));

test("Admin backups page renders snapshot list and actions", () => {
  const queryClient = new QueryClient();

  render(
    <QueryClientProvider client={queryClient}>
      <AdminBackupsPage />
    </QueryClientProvider>,
  );

  expect(screen.getByRole("heading", { name: "Backup & Restore" })).toBeInTheDocument();
  expect(screen.getByText("Server-Backups")).toBeInTheDocument();
  expect(screen.getByText(/snapshot-1/i)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Backup jetzt erstellen/i })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Download/i })).toBeInTheDocument();
  expect(screen.getByText("docs/backup-restore.md")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Restore/i })).not.toBeInTheDocument();
});
