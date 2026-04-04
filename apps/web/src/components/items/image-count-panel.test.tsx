import React from "react";
import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";

import { ImageCountPanel } from "@/components/items/image-count-panel";

test("AI Count Panel renders", () => {
  render(<ImageCountPanel />);
  expect(screen.getByText(/AI-Zaehlevorschlag/i)).toBeInTheDocument();
});
