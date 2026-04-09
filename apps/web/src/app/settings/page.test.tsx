import React from "react";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, test, vi } from "vitest";

import SettingsPage from "@/app/settings/page";

vi.mock("@/components/ui/theme-provider", () => ({
  useThemeSettings: () => ({
    settings: { theme_mode: "SYSTEM", theme_plate: "DEFAULT" },
    resolvedMode: "LIGHT",
    isSaving: false,
    updateSettings: vi.fn()
  })
}));

vi.mock("@/features/settings/hooks", () => ({
  useUserProfile: () => ({ data: { id: "user-1", email: "admin@meinlager.local", is_active: true } })
}));

test("Settings page renders appearance and color palette choices", () => {
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <SettingsPage />
    </QueryClientProvider>
  );

  expect(screen.getByText("Einstellungen")).toBeInTheDocument();
  expect(screen.getByText("Darstellung")).toBeInTheDocument();
  expect(screen.getByText("Farbpalette")).toBeInTheDocument();
  expect(screen.getAllByText("System").length).toBeGreaterThan(0);
  expect(screen.getByText("Standard")).toBeInTheDocument();
  expect(screen.getByText("Indigo")).toBeInTheDocument();
});
