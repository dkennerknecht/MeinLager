import { setImmediate } from "node:timers/promises";
import * as matchers from "@testing-library/jest-dom/matchers";
import { cleanup } from "@testing-library/react/pure";
import { afterEach, expect } from "vitest";

expect.extend(matchers);

if (typeof window !== "undefined") {
  afterEach(async () => {
    cleanup();
    // Let queued React scheduler callbacks run before Vitest removes jsdom's globals.
    await setImmediate();
  });
}

if (typeof window !== "undefined" && typeof window.matchMedia !== "function") {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false
    })
  });
}
