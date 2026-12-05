import React from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, test } from "vitest";

import { ItemForm } from "@/components/forms/item-form";

test("ItemForm renders", () => {
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <ItemForm units={[{ value: "pcs", canonical_value: "pcs" }, { value: "set", canonical_value: "set" }]} />
    </QueryClientProvider>
  );
  expect(screen.getByPlaceholderText("Name")).toBeInTheDocument();
  expect(screen.getByRole("combobox", { name: "Einheit" })).toBeInTheDocument();
  expect(screen.getByPlaceholderText("Startbestand")).toBeInTheDocument();
  expect(screen.getByRole("combobox", { name: "Lagerort" })).toBeInTheDocument();
  expect(screen.getByText("Bilder hinzufügen")).toBeInTheDocument();
  expect(screen.getByRole("option", { name: "pcs" })).toBeInTheDocument();
  expect(screen.getByText("Artikel speichern")).toBeInTheDocument();
});

test("ItemForm enables bin selection when a drawer with bins is selected", async () => {
  const queryClient = new QueryClient();
  const user = userEvent.setup();

  const { container } = render(
    <QueryClientProvider client={queryClient}>
      <ItemForm
        locations={[
          {
            id: "loc-1",
            name: "Buero",
            code: "BU",
            shelves: [
              {
                id: "shelf-1",
                code: "FA",
                drawers: [
                  {
                    id: "drawer-1",
                    code: "01",
                    bins: [
                      { id: "bin-1", code: "01" },
                      { id: "bin-2", code: "02" },
                    ],
                  },
                ],
              },
            ],
          },
        ]}
      />
    </QueryClientProvider>
  );

  const form = within(container);
  const locationSelect = form.getByRole("combobox", { name: "Lagerort" });
  const shelfSelect = form.getByRole("combobox", { name: "Regal" });
  const drawerSelect = form.getByRole("combobox", { name: "Schublade" });
  const binSelect = form.getByRole("combobox", { name: "Fach" });

  expect(binSelect).toBeDisabled();

  await user.selectOptions(locationSelect, "loc-1");
  await user.selectOptions(shelfSelect, "shelf-1");
  await user.selectOptions(drawerSelect, "drawer-1");

  expect(binSelect).not.toBeDisabled();
  expect(screen.getByRole("option", { name: "Fach 01" })).toBeInTheDocument();

  await user.selectOptions(binSelect, "bin-2");
  expect(binSelect).toHaveValue("bin-2");
});
