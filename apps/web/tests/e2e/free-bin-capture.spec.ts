import { devices, expect, test } from "@playwright/test";

test.use({ ...devices["iPad Mini"] });

test("a free bin in the shelf view opens quick capture with the bin selected", async ({ page }) => {
  const drawer = {
    id: "drawer-31", code: "31", bins: [{ id: "bin-1", code: "1" }, { id: "bin-2", code: "2" }],
    item_count: 1, bin_count: 2, occupied_bin_count: 1, occupancy_state: "PARTIAL"
  };
  const target = {
    kind: "drawer", id: drawer.id, label: "Werkstatt / FA / Schublade 31",
    bins: drawer.bins.map(({ id, code }) => ({ id, label: `Fach ${code}` }))
  };
  const draft = { id: "photo-01", target, suggestion_status: "disabled" };
  let publishedBinId: string | undefined;

  await page.route("**/api/v1/**", async (route) => {
    switch (new URL(route.request().url()).pathname) {
      case "/api/v1/auth/session":
        return route.fulfill({ json: {
          user: { id: "tablet-test", email: "tester@example.test", is_active: true, must_change_password: false },
          roles: [{ id: "editor", name: "EDITOR" }]
        } });
      case "/api/v1/storage/shelves/shelf-fa":
        return route.fulfill({ json: {
          id: "shelf-fa", code: "FA", layout_blocks: [{ rows: 1, columns: 1, position: 0 }],
          drawers: [drawer], items: [{ item_id: "item-1", item_name: "Lötspitze", drawer_id: drawer.id, bin_id: "bin-1" }]
        } });
      case "/api/v1/storage-overview":
        return route.fulfill({ json: { locations: [] } });
      case "/api/v1/capture/targets/drawer/drawer-31":
        return route.fulfill({ json: target });
      case "/api/v1/capture/drafts":
        return route.fulfill({ json: route.request().method() === "POST" ? draft : { drafts: [], has_more: false, ai_available: false } });
      case "/api/v1/capture/drafts/photo-01":
        return route.fulfill({ json: draft });
      case "/api/v1/capture/drafts/photo-01/publish":
        publishedBinId = route.request().postDataJSON().bin_id;
        return route.fulfill({ json: { item_id: "item-2" } });
      default:
        return route.fulfill({ status: 404, json: {} });
    }
  });

  await page.goto("/storage/shelves/shelf-fa");
  await page.getByRole("button", { name: "Verstanden" }).tap();
  await page.getByRole("button", { name: "Schublade 31, 1 von 2 Fächern belegt" }).tap();
  await expect(page.getByPlaceholder("Artikel für Schublade 31 suchen")).toBeVisible();
  const freeBins = page.getByRole("region", { name: "Freie Fächer" });
  await expect(freeBins.getByRole("link")).toHaveCount(1);
  await freeBins.getByRole("link", { name: "Artikel für Fach 2 erfassen" }).tap();
  await expect(page).toHaveURL(/\/capture\/drawer\/drawer-31\?bin=bin-2$/);
  await expect(page.getByText("Zielfach: Fach 2")).toBeVisible();
  await page.getByLabel("Artikelfoto aufnehmen").setInputFiles({ name: "foto.jpg", mimeType: "image/jpeg", buffer: Buffer.from("mock image") });
  await page.getByLabel("Artikeltitel").fill("Schalter");
  await expect(page.getByRole("combobox", { name: "Fach", exact: true })).toHaveValue("bin-2");
  await page.getByRole("button", { name: "Artikel speichern" }).tap();
  await expect(page.getByRole("link", { name: "Artikel öffnen" })).toHaveAttribute("href", "/items/item-2");
  expect(publishedBinId).toBe("bin-2");
});
