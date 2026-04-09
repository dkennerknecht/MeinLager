import React from "react";
import { render, screen } from "@testing-library/react";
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
