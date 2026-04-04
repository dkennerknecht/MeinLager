import React from "react";
import { render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import ItemsPage from "@/app/items/page";

vi.mock("@/features/items/hooks", () => ({
  useItems: () => ({ data: [], isLoading: false, error: null })
}));

test("Items page shows empty state", () => {
  render(<ItemsPage />);
  expect(screen.getByText("Keine Artikel vorhanden")).toBeInTheDocument();
});
