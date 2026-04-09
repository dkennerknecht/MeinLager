import { expect, test } from "@playwright/test";
import { writeFileSync } from "node:fs";

import { createItemViaApi, createMovementViaApi, fetchItemViaApi, getMeta, loginAsAdmin } from "./helpers";

test.describe.configure({ mode: "serial" });

const adminEmail = process.env.ADMIN_EMAIL ?? "admin@meinlager.local";
const adminPassword = process.env.ADMIN_PASSWORD ?? "meinlager-admin";

test("unauthenticated settings route redirects to login and local login works", async ({ page }) => {
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/login\?next=%2Fsettings/);
  await expect(page.getByRole("heading", { name: "Mit lokalem Benutzer anmelden" })).toBeVisible();

  await page.getByLabel("E-Mail").fill(adminEmail);
  await page.getByLabel("Passwort").fill(adminPassword);
  await page.getByRole("button", { name: "Anmelden" }).click();
  await expect(page.getByRole("heading", { name: "Einstellungen" })).toBeVisible();

  await page.getByRole("button", { name: "Darstellung Dunkel auswählen" }).click();
  await expect(page.getByText("Darstellung gespeichert.")).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.themeMode)).toBe("dark");

  await page.getByRole("button", { name: "Farbpalette Rot auswählen" }).click();
  await expect(page.getByText("Farbpalette gespeichert.")).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.themePlate)).toBe("red");

  await page.reload();
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.themeMode)).toBe("dark");
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.themePlate)).toBe("red");
});

test("login session bootstrap and item flow work in the browser", async ({ page, request }, testInfo) => {
  const cookieHeader = await loginAsAdmin(page, request);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Artikel" }).first()).toBeVisible();

  const uniqueName = `E2E Item ${Date.now()}`;
  await page.getByRole("link", { name: "Artikel" }).first().click();
  await page.getByRole("link", { name: "Neuer Artikel" }).click();
  await page.getByPlaceholder("Name").fill(uniqueName);
  await page.getByPlaceholder("Hersteller").fill("E2E Labs");
  await page.getByPlaceholder("Beschreibung").fill("Smoke flow item");
  await page.getByLabel("Kategorie").selectOption({ index: 1 });
  await page.getByLabel("Typ").selectOption({ index: 1 });
  await page.getByPlaceholder("Mindestbestand").fill("10");
  await page.getByRole("button", { name: "Artikel speichern" }).click();

  await expect(page.getByRole("heading", { name: uniqueName })).toBeVisible();

  await page.getByPlaceholder("Menge").first().fill("5");
  await page.getByPlaceholder("Grund").fill("DELIVERY");
  await page.getByRole("button", { name: "Buchen" }).click();
  await expect(page.getByText("Bestandsbewegung gespeichert.").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Bestandslage" })).toBeVisible();

  await page.getByPlaceholder("Menge").nth(1).fill("2");
  await page.getByPlaceholder("Ziel").fill("Projekt E2E");
  await page.getByRole("button", { name: "Reservieren" }).click();
  await expect(page.getByText("Projekt E2E")).toBeVisible();

  await page.getByRole("button", { name: "Freigeben" }).click();
  await expect(page.getByText("Reservierung freigegeben.").first()).toBeVisible();

  const sessionResponse = await request.get("http://127.0.0.1:8000/api/v1/auth/session", {
    headers: { Cookie: cookieHeader }
  });
  expect(sessionResponse.ok()).toBeTruthy();

  writeFileSync(testInfo.outputPath("item-flow.txt"), uniqueName);
});

test("inventory session flow can add rows and finalize", async ({ page, request }) => {
  const cookieHeader = await loginAsAdmin(page, request);
  const meta = await getMeta(request, cookieHeader);
  const item = await createItemViaApi(request, cookieHeader, {
    name: `Inventory Flow ${Date.now()}`,
    manufacturer: "E2E Labs",
    category_id: meta.categories[0]?.id,
    item_type_id: meta.item_types[0]?.id
  });
  await createMovementViaApi(request, cookieHeader, item.id, 5);

  await page.goto("/inventory");
  const sessionName = `April Smoke ${Date.now()}`;
  await page.getByPlaceholder("Inventurname").fill(sessionName);
  await page.getByRole("button", { name: "Inventur anlegen" }).click();
  await expect(page.getByText(sessionName).first()).toBeVisible();
  await page.getByRole("link", { name: "Öffnen" }).first().click();

  await page.getByLabel("Artikel für Inventurzeile").selectOption(item.id);
  await page.getByRole("button", { name: "Zeile hinzufügen" }).click();
  await expect(page.getByText(/Erwartet/)).toBeVisible();

  await page.getByPlaceholder("Gezählter Bestand").fill("7");
  await page.getByRole("button", { name: "Zeile speichern" }).click();
  await expect(page.getByText("Delta 2")).toBeVisible();

  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Finalisieren" }).click();
  await expect(page.getByText("Status: FINALIZED")).toBeVisible();

  const detail = await fetchItemViaApi(request, cookieHeader, item.id);
  expect(detail.current_stock).toBe(7);
});

test("csv import validate and apply flow works", async ({ page, request }, testInfo) => {
  await loginAsAdmin(page, request);
  const csvPath = testInfo.outputPath("items-import.csv");
  writeFileSync(
    csvPath,
    "name,manufacturer,description,category,item_type,unit,minimum_stock,location,shelf,drawer,bin\nE2E Imported,Import Labs,Imported from smoke,General,Standard,pcs,1,IMP,S1,D1,B1\n"
  );

  await page.goto("/import");
  await page.locator('input[type="file"]').setInputFiles(csvPath);
  await expect(page.getByText("Import · Validierung")).toBeVisible();
  await page.getByRole("button", { name: "Import anwenden" }).click();
  await expect(page.getByText("Import erfolgreich angewendet.")).toBeVisible();

  await page.goto("/items");
  await expect(page.getByText("E2E Imported").first()).toBeVisible();
});
