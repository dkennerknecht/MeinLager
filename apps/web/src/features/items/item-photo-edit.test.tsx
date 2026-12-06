import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, test, vi } from "vitest";

import { ItemPhotoEdit } from "./item-photo-edit";

const api = vi.hoisted(() => ({ choosePhotoDisplay: vi.fn(), cropPhotoEdit: vi.fn(), getPhotoEdit: vi.fn(), queuePhotoEdit: vi.fn() }));
vi.mock("./item-photo-edit-api", () => api);

function renderEdit(canEdit = true) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <ItemPhotoEdit canEdit={canEdit} imageId="photo" itemId="item" originalUrl="https://meinlager.home/uploads/items/item/abc.jpg" />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  vi.resetAllMocks();
});

test("the selected original is only queued when the editor requests it", async () => {
  api.getPhotoEdit.mockResolvedValue({ available: true, status: "not_started", edited_url: null });
  api.queuePhotoEdit.mockResolvedValue({ available: true, status: "queued", edited_url: null });
  renderEdit();
  const button = await screen.findByRole("button", { name: "Mit KI aufbereiten" });
  expect(api.queuePhotoEdit).not.toHaveBeenCalled();
  fireEvent.click(button);
  expect(await screen.findByRole("status")).toHaveTextContent("im Hintergrund");
  expect(api.queuePhotoEdit).toHaveBeenCalledWith("item", "photo");
  expect(screen.getByRole("button", { name: "KI-Aufbereitung läuft" })).toBeDisabled();
});

test("viewers can compare the labeled photos without queueing an edit", async () => {
  api.getPhotoEdit.mockResolvedValue({ available: true, status: "ready", edited_url: "/uploads/item-edits/photo/edit.jpg" });
  renderEdit(false);
  const original = await screen.findByRole("img", { name: "Original" });
  const variant = screen.getByRole("img", { name: "KI-Version" });
  expect(original).toHaveAttribute("src", "https://meinlager.home/uploads/items/item/abc.jpg");
  expect(variant.getAttribute("src")).toContain("/uploads/item-edits/photo/edit.jpg");
  expect(screen.queryByRole("button", { name: "Mit KI aufbereiten" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Vergleich ausblenden" }));
  expect(screen.queryByRole("img", { name: "KI-Version" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Original und KI-Version vergleichen" }));
  expect(screen.getByRole("img", { name: "KI-Version" })).toBeInTheDocument();
});

test("editors can take over and revert the AI version", async () => {
  const ready = { available: true, status: "ready", edited_url: "/uploads/item-edits/photo/edit.jpg" };
  api.getPhotoEdit.mockResolvedValue(ready);
  api.choosePhotoDisplay.mockResolvedValueOnce({ ...ready, preferred: true }).mockResolvedValueOnce({ ...ready, preferred: false });
  renderEdit();
  fireEvent.click(await screen.findByRole("button", { name: "KI-Version übernehmen" }));
  expect(await screen.findByRole("status")).toHaveTextContent("Anzeigebild");
  expect(api.choosePhotoDisplay).toHaveBeenCalledWith("item", "photo", true);
  fireEvent.click(screen.getByRole("button", { name: "Original anzeigen" }));
  await screen.findByRole("button", { name: "KI-Version übernehmen" });
  expect(api.choosePhotoDisplay).toHaveBeenCalledWith("item", "photo", false);
});
