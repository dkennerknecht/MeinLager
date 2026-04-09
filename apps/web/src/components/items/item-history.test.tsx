import React from "react";
import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";

import { ItemHistory } from "@/components/items/item-history";

test("ItemHistory renders empty state", () => {
  render(<ItemHistory entries={[]} />);

  expect(screen.getByRole("heading", { name: "Verlauf" })).toBeInTheDocument();
  expect(screen.getByText("Noch keine Historie vorhanden.")).toBeInTheDocument();
});

test("ItemHistory renders field changes", () => {
  render(
    <ItemHistory
      entries={[
        {
          id: "audit:1",
          entry_type: "ITEM_UPDATED",
          occurred_at: "2026-04-08T10:15:00Z",
          actor_label: "writer@example.com",
          title: "Artikel aktualisiert",
          description: null,
          changes: [{ field: "manufacturer", label: "Hersteller", before: "Alt", after: "Neu" }],
          meta: null
        }
      ]}
    />
  );

  expect(screen.getByText("Artikel aktualisiert")).toBeInTheDocument();
  expect(screen.getByText("Hersteller")).toBeInTheDocument();
  expect(screen.getByText("Vorher: Alt")).toBeInTheDocument();
  expect(screen.getByText("Nachher: Neu")).toBeInTheDocument();
});
