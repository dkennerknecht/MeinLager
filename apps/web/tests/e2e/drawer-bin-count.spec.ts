import { devices, expect, test } from "@playwright/test";

test.use({ ...devices["iPad Mini"] });

test("the drawer reads its saved bins and applies an expanded count only once", async ({ page }) => {
  const drawerId = "drawer-06";
  const bins = [{ id: "bin-1", code: "1" }, { id: "bin-2", code: "2" }];
  const requests: unknown[] = [];

  await page.route("**/api/v1/**", async (route) => {
    switch (new URL(route.request().url()).pathname) {
      case "/api/v1/auth/session":
        return route.fulfill({ json: {
          user: { id: "tablet-test", email: "tester@example.test", is_active: true, must_change_password: false },
          roles: [{ id: "admin", name: "ADMINISTRATOR" }]
        } });
      case `/api/v1/storage/drawers/${drawerId}`:
        // The previous API returned the bins without bin_count.
        return route.fulfill({ json: {
          id: drawerId, code: "06", bins,
          items: [{ item_id: "item-2", item_name: "Spannungswandler", drawer_id: drawerId, bin_id: "bin-2" }]
        } });
      case `/api/v1/admin/storage/drawers/${drawerId}/bins/adjust`:
        requests.push(route.request().postDataJSON());
        bins.push({ id: "bin-3", code: "3" });
        return route.fulfill({ json: { count: bins.length } });
      default:
        return route.fulfill({ status: 404, json: {} });
    }
  });

  await page.goto(`/storage/drawers/${drawerId}`);
  await page.getByRole("button", { name: "Verstanden" }).tap();
  const count = page.getByRole("spinbutton", { name: "Fachanzahl" });
  const apply = page.getByRole("button", { name: "Anwenden" });
  await expect(count).toHaveValue("2");
  await expect(apply).toBeDisabled();
  await page.getByRole("button", { name: "Fachanzahl reduzieren" }).tap();
  await expect(count).toHaveValue("1");
  await page.getByRole("button", { name: "Fachanzahl erhöhen" }).tap();
  await page.getByRole("button", { name: "Fachanzahl erhöhen" }).tap();
  await expect(count).toHaveValue("3");
  expect(requests).toEqual([]);
  await apply.tap();
  await expect(page.getByText("Fachanzahl gespeichert: 3.")).toBeVisible();
  expect(requests).toEqual([{ target_count: 3, code_prefix: "", expected_count: 2 }]);
  await expect(page.getByRole("combobox")).toHaveValue("bin-2");
  await expect(page.getByRole("link", { name: "Artikel für Fach 3 erfassen" })).toBeVisible();
});
