import React from "react";
import { render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import InventoryPage from "@/app/inventory/page";
import { QueryProvider } from "@/components/ui/query-provider";

vi.mock("@/features/inventory/hooks", () => ({
  useInventorySessions: () => ({ data: [] })
}));

test("Inventory session list renders empty state", () => {
  render(
    <QueryProvider>
      <InventoryPage />
    </QueryProvider>
  );
  expect(screen.getByText("Keine Inventur-Sessions")).toBeInTheDocument();
});
