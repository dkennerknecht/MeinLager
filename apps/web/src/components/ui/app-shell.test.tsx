import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

import { AppShell } from "@/components/ui/app-shell";

vi.mock("next/navigation", () => ({
  usePathname: () => "/items",
  useRouter: () => ({ replace: vi.fn() })
}));

vi.mock("@/components/ui/session-provider", () => ({
  useSession: () => ({
    session: {
      user: { id: "user-1", email: "admin@meinlager.local", is_active: true, must_change_password: false },
      roles: [{ id: "role-1", name: "ADMINISTRATOR" }]
    },
    logout: vi.fn(),
    isLoading: false
  })
}));

vi.mock("@/components/ui/theme-provider", () => ({
  useThemeSettings: () => ({
    settings: { theme_mode: "SYSTEM", theme_plate: "DEFAULT" },
    resolvedMode: "LIGHT",
    isSaving: false,
    updateSettings: vi.fn()
  })
}));

vi.mock("@/features/settings/hooks", () => ({
  useUserProfile: () => ({ data: null })
}));

beforeEach(() => {
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    value: {
      getItem: vi.fn(() => null),
      setItem: vi.fn(),
      removeItem: vi.fn(),
      clear: vi.fn()
    }
  });
});

test("App shell renders navigation and opens mobile sheet", () => {
  const { container } = render(
    <AppShell>
      <div>Inhalt</div>
    </AppShell>
  );

  const mobileBrandHeading = container.querySelector("header.lg\\:hidden h1");
  expect(mobileBrandHeading).toBeTruthy();
  expect(mobileBrandHeading).toHaveTextContent("MeinLager");
  expect(screen.getAllByText("Dashboard").length).toBeGreaterThan(0);
  expect(screen.getAllByText("Artikel").length).toBeGreaterThan(0);

  fireEvent.click(screen.getByLabelText("Navigation öffnen"));
  expect(screen.getByText("Navigation")).toBeInTheDocument();
  expect(screen.getAllByText("Admin").length).toBeGreaterThan(0);

  fireEvent.click(screen.getByRole("button", { name: /admin/i }));
  expect(screen.getAllByText("admin@meinlager.local").length).toBeGreaterThan(0);
  expect(screen.getAllByText("Abmelden").length).toBeGreaterThan(0);
});
