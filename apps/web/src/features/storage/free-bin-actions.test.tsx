import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { FreeBinActions } from "./free-bin-actions";

const session = vi.hoisted(() => ({ role: "EDITOR" }));
vi.mock("@/components/ui/session-provider", () => ({
  useSession: () => ({ session: { roles: [{ name: session.role }] } }),
}));

const bins = [{ id: "bin-1", code: "1" }, { id: "bin-2", code: "2" }];

describe("free storage-bin actions", () => {
  it("links only the free bin to quick capture in the selected drawer", () => {
    render(<FreeBinActions bins={bins} id="drawer-31" items={[{ bin_id: "bin-1" }, { bin_id: null }]} kind="drawer" />);

    expect(screen.getByRole("link", { name: "Artikel für Fach 2 erfassen" })).toHaveAttribute("href", "/capture/drawer/drawer-31?bin=bin-2");
    expect(screen.queryByRole("link", { name: "Artikel für Fach 1 erfassen" })).not.toBeInTheDocument();
  });

  it("hides the section when all bins are occupied or the user cannot create items", () => {
    const { rerender } = render(<FreeBinActions bins={bins} id="drawer-31" items={bins.map(({ id }) => ({ bin_id: id }))} kind="drawer" />);
    expect(screen.queryByRole("region", { name: "Freie Fächer" })).not.toBeInTheDocument();

    session.role = "VIEWER";
    try {
      rerender(<FreeBinActions bins={bins} id="drawer-31" items={[]} kind="drawer" />);
      expect(screen.queryByRole("region", { name: "Freie Fächer" })).not.toBeInTheDocument();
    } finally {
      session.role = "EDITOR";
    }
  });
});
