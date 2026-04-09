import React from "react";
import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";

import { ImageCountPanel } from "@/components/items/image-count-panel";

test("KI Count Panel renders", () => {
  render(<ImageCountPanel />);
  expect(screen.getByRole("heading", { name: "KI-Zählvorschlag" })).toBeInTheDocument();
});
