// @vitest-environment node

import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium, type Browser, type Locator, type Page } from "@playwright/test";
import tailwindcss from "@tailwindcss/postcss";
import postcss from "postcss";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "vitest";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusPill } from "@/components/ui/status-pill";
import { themePaletteOptions } from "@/features/settings/types";

const webRoot = resolve(__dirname, "../../..");
const stylesheet = resolve(webRoot, "src/app/globals.css");

const tones = ["neutral", "accent", "success", "warning", "danger"] as const;
const fixture = renderToStaticMarkup(
  <main className="space-y-4 p-6">
    <div className="flex flex-wrap gap-3 bg-surface-strong p-4">
      <Button>Primary</Button>
      <Button className="border border-border bg-surface-strong text-ink hover:bg-surface">Secondary</Button>
      <Button variant="danger">Danger</Button>
      <Button className="bg-danger text-white hover:bg-danger/90">Legacy danger</Button>
      <button className="rounded-xl bg-danger px-3 py-2 text-white" type="button">Direct danger</button>
      <Input aria-label="Search" placeholder="Item name" />
      <select
        aria-label="Location"
        className="rounded-xl border border-border bg-surface outline-hidden focus:border-accent/45 focus:bg-surface-strong"
      >
        <option>Warehouse</option>
      </select>
      <span className="text-accent">Accent text</span>
    </div>
    <div className="flex flex-wrap gap-2">
      <Badge>Badge</Badge>
      {tones.map((tone) => <StatusPill key={tone} tone={tone}>{tone}</StatusPill>)}
    </div>
  </main>
);

type Paint = { color: "color" | "backgroundColor" | "borderTopColor" | "outlineColor"; pseudo?: string; parent?: boolean };

function contrast(locator: Locator, a: Paint, b: Paint) {
  return locator.evaluate((element, paints) => {
    // Let Chromium convert CSS color-mix() and all CSS color spaces to sRGB first.
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext("2d")!;
    const channelWeights = [0.2126, 0.7152, 0.0722];
    const luminance = ({ color, pseudo, parent }: Paint) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = getComputedStyle(parent ? element.parentElement! : element, pseudo)[color];
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, alpha] = ctx.getImageData(0, 0, 1, 1).data;
      if (alpha !== 255) throw new Error(`The contrast fixture expects opaque colors: ${ctx.fillStyle}`);
      return [r, g, b].reduce((sum, channel, index) => {
        const srgb = channel / 255;
        const linear = srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
        return sum + linear * channelWeights[index];
      }, 0);
    };
    const [first, second] = paints.map(luminance);
    return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
  }, [a, b]);
}

const foreground = { color: "color" } as const;
const background = { color: "backgroundColor" } as const;
const parentBackground = { ...background, parent: true } as const;
const border = { color: "borderTopColor" } as const;
const outline = { color: "outlineColor" } as const;

function paint(locator: Locator, property: string) {
  return locator.evaluate((element, name) => getComputedStyle(element).getPropertyValue(name), property);
}

async function expectKeyboardOutline(locator: Locator) {
  expect(await locator.evaluate((element) => element.matches(":focus-visible"))).toBe(true);
  expect(await paint(locator, "outline-style")).toBe("solid");
  expect(await paint(locator, "outline-width")).toBe("2px");
  expect(await paint(locator, "outline-offset")).toBe("2px");
}

const combinations = ["light", "dark"].flatMap((mode) =>
  themePaletteOptions.map(({ cssValue }) => [mode, cssValue] as const)
);

// Opt in with MEINLAGER_THEME_BROWSER=1 (bundled Chromium) or =chrome (installed Chrome).
describe.skipIf(!process.env.MEINLAGER_THEME_BROWSER)("Chromium theme contrast", () => {
  let browser: Browser | undefined;
  let page: Page;
  let css: string;
  const minima = { text: Infinity, controls: Infinity };

  beforeAll(async () => {
    const result = await postcss([tailwindcss({ base: webRoot })]).process(
      await readFile(stylesheet, "utf8"),
      { from: stylesheet }
    );
    css = result.css;
    const channel = process.env.MEINLAGER_THEME_BROWSER;
    browser = await chromium.launch(channel === "1" ? {} : { channel });
  }, 15_000);

  beforeEach(async () => {
    page = await browser!.newPage({ reducedMotion: "reduce" });
    page.setDefaultTimeout(4_000);
  });

  afterEach(async () => { await page?.close(); });

  afterAll(async () => {
    await browser?.close();
    if (Number.isFinite(minima.text) && Number.isFinite(minima.controls)) {
      console.info(`Minimum contrast: text ${minima.text.toFixed(2)}:1; control boundaries and focus ${minima.controls.toFixed(2)}:1`);
    }
  });

  test.each(combinations)(
    "%s / %s: readable text and identifiable controls",
    async (mode, cssValue) => {
      await page.setContent(`<!doctype html><html lang="en" data-theme-mode="${mode}" data-theme-plate="${cssValue}"><body>${fixture}</body></html>`);
      await page.addStyleTag({ content: css });
      expect(await paint(page.locator("html"), "color-scheme")).toBe(mode);

      async function check(label: string, locator: Locator, a: Paint, b: Paint, minimum = 4.5) {
        const ratio = await contrast(locator, a, b);
        const group = minimum === 4.5 ? "text" : "controls";
        minima[group] = Math.min(minima[group], ratio);
        expect.soft(ratio, label).toBeGreaterThanOrEqual(minimum);
      }

      const primary = page.getByRole("button", { name: "Primary" });
      await page.keyboard.press("Tab");
      await expectKeyboardOutline(primary);
      await check("button keyboard outline", primary, outline, parentBackground, 3);

      const input = page.getByRole("textbox", { name: "Search" });
      const select = page.getByRole("combobox", { name: "Location" });
      for (const [label, control] of [["input", input], ["select", select]] as const) {
        await check(`${label} text`, control, foreground, background);
        await check(`${label} inner boundary`, control, border, background, 3);
        await check(`${label} outer boundary`, control, border, parentBackground, 3);
      }
      await check("placeholder", input, { ...foreground, pseudo: "::placeholder" }, background);

      await page.getByRole("button", { name: "Direct danger", exact: true }).focus();
      for (const [label, control] of [["input", input], ["select", select]] as const) {
        await page.keyboard.press("Tab");
        await expectKeyboardOutline(control);
        await check(`${label} keyboard outline`, control, outline, parentBackground, 3);
        await check(`${label} focused boundary`, control, border, background, 3);
      }

      for (const label of ["Primary", "Secondary", "Danger", "Legacy danger", "Direct danger"]) {
        const button = page.getByRole("button", { name: label, exact: true });
        const initialFill = await paint(button, "background-color");
        await check(`${label} text`, button, foreground, background);
        if (label !== "Secondary") await check(`${label} fill`, button, background, parentBackground, 3);
        await button.hover();
        expect(await paint(button, "background-color")).not.toBe(initialFill);
        if (label !== "Secondary") {
          await check(`${label} hovered fill`, button, background, parentBackground, 3);
        }
        await check(`${label} hovered text`, button, foreground, background);
      }
      await check("accent text on raised surface", page.getByText("Accent text"), foreground, parentBackground);
      await check("badge", page.getByText("Badge", { exact: true }), foreground, background);
      for (const tone of tones) {
        const pill = page.getByText(tone, { exact: true });
        await check(`${tone} pill`, pill, foreground, background);
      }
    },
    15_000
  );

  test("light defaults render before the theme provider and focus survives forced colors", async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.setContent(`<!doctype html><html lang="en"><body>${fixture}</body></html>`);
    await page.addStyleTag({ content: css });
    expect(await paint(page.locator("html"), "color-scheme")).toBe("light");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    const primary = page.getByRole("button", { name: "Primary" });
    expect(await contrast(primary, foreground, background)).toBeGreaterThanOrEqual(4.5);

    await page.emulateMedia({ forcedColors: "active" });
    await page.keyboard.press("Tab");
    await expectKeyboardOutline(primary);
  });
});
