import React from "react";
import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";

import AdminOverviewPage from "@/app/admin/page";

test("Admin overview renders dedicated technical sets view", () => {
  render(<AdminOverviewPage />);

  expect(screen.getByRole("heading", { name: "Admin" })).toBeInTheDocument();
  expect(screen.getByText("Benutzer")).toBeInTheDocument();
  expect(screen.getByText("Backup & Restore")).toBeInTheDocument();
  expect(screen.getByText("Count-ML Training")).toBeInTheDocument();
  expect(screen.getByText("Attribut-Sets")).toBeInTheDocument();
  expect(screen.getAllByRole("link", { name: /Öffnen/i })).toHaveLength(7);
});
