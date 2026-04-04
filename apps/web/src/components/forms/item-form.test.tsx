import React from "react";
import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";

import { ItemForm } from "@/components/forms/item-form";

test("ItemForm renders", () => {
  render(<ItemForm />);
  expect(screen.getByPlaceholderText("Name")).toBeInTheDocument();
  expect(screen.getByText("Artikel speichern")).toBeInTheDocument();
});
