import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import { AppShell } from "@/components/ui/app-shell";

vi.mock("next/navigation", () => ({
  usePathname: () => "/items"
}));

test("App shell renders navigation and opens mobile sheet", () => {
  render(
    <AppShell>
      <div>Inhalt</div>
    </AppShell>
  );

  expect(screen.getAllByText("Dashboard").length).toBeGreaterThan(0);
  expect(screen.getAllByText("Artikel").length).toBeGreaterThan(0);

  fireEvent.click(screen.getByLabelText("Navigation öffnen"));
  expect(screen.getByText("Navigation")).toBeInTheDocument();
  expect(screen.getAllByText("Admin").length).toBeGreaterThan(0);
});
