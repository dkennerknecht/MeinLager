import React from "react";
import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";

import ImportPage from "@/app/import/page";
import { QueryProvider } from "@/components/ui/query-provider";

test("Import page shows validation summary title after render shell", () => {
  render(
    <QueryProvider>
      <ImportPage />
    </QueryProvider>
  );
  expect(screen.getByText("CSV Import")).toBeInTheDocument();
});
