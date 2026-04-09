import { expect, test } from "vitest";

import { ITEM_IMAGE_MAX_COUNT, ITEM_IMAGE_MAX_FILE_SIZE_MB, validateItemImageFiles } from "@/features/items/upload-validation";

test("validateItemImageFiles rejects files larger than the configured size", () => {
  const oversizedFile = new File(["x".repeat(ITEM_IMAGE_MAX_FILE_SIZE_MB * 1024 * 1024 + 1)], "oversized.png", { type: "image/png" });

  expect(validateItemImageFiles([oversizedFile])).toBe(`"oversized.png" ist größer als ${ITEM_IMAGE_MAX_FILE_SIZE_MB} MB.`);
});

test("validateItemImageFiles rejects uploads beyond the per-item image limit", () => {
  const file = new File(["ok"], "ok.png", { type: "image/png" });

  expect(validateItemImageFiles([file], ITEM_IMAGE_MAX_COUNT)).toBe(`Pro Artikel sind maximal ${ITEM_IMAGE_MAX_COUNT} Bilder erlaubt.`);
});
