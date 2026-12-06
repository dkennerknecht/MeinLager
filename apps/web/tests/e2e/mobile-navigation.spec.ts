import { devices, expect, test } from "@playwright/test";

test.use({ ...devices["iPad Mini"] });

test("iPad navigation opens on the left and dismisses on outside tap", async ({ page }) => {
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/v1/auth/session") {
      await route.fulfill({
        json: {
          user: { id: "tablet-test", email: "tester@example.test", is_active: true, must_change_password: false },
          roles: [{ id: "editor", name: "EDITOR" }]
        }
      });
    } else {
      await route.fulfill({ status: 404, json: {} });
    }
  });
  await page.goto("/items");
  const trigger = page.getByRole("button", { name: "Navigation öffnen" });
  await trigger.tap();
  const menu = page.getByRole("dialog", { name: "Navigation" });
  const title = menu.getByRole("heading", { name: "Navigation" });
  await expect(title).toBeVisible();
  expect((await title.boundingBox())!.x).toBeLessThan(80);
  await title.tap();
  await expect(menu).toBeVisible();

  const viewport = page.viewportSize()!;
  await page.touchscreen.tap(viewport.width - 25, viewport.height / 2);
  await expect(menu).toBeHidden();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");

  await trigger.tap();
  await page.touchscreen.tap(4, 4);
  await expect(menu).toBeHidden();

  await trigger.tap();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();

  await trigger.tap();
  await page.setViewportSize({ width: 1200, height: 900 });
  await expect(menu).toBeHidden();
  await page.setViewportSize(viewport);
  await expect(trigger).toBeVisible();
  await expect(menu).toBeHidden();
});
