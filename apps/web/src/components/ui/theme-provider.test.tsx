import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, test, vi } from "vitest";

import { ThemeProvider, useThemeSettings } from "@/components/ui/theme-provider";

const mockUseUserSettings = vi.fn();
const mockUpdateUserSettings = vi.fn();

vi.mock("@/features/settings/hooks", () => ({
  useUserSettings: () => mockUseUserSettings()
}));

vi.mock("@/components/ui/session-provider", () => ({
  useSession: () => ({
    isAuthenticated: true
  })
}));

vi.mock("@/features/settings/api", () => ({
  updateUserSettings: (payload: unknown) => mockUpdateUserSettings(payload)
}));

function ThemeConsumer() {
  const { settings, resolvedMode, updateSettings } = useThemeSettings();

  return (
    <div>
      <span>{`${settings.theme_mode}:${settings.theme_plate}:${resolvedMode}`}</span>
      <button
        onClick={() => updateSettings({ theme_mode: "DARK", theme_plate: "RED" })}
        type="button"
      >
        speichern
      </button>
    </div>
  );
}

test("Theme provider applies fetched settings and updates root theme attributes", async () => {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: () => ({
      matches: true,
      media: "(prefers-color-scheme: dark)",
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false
    })
  });

  mockUseUserSettings.mockReturnValue({
    data: { theme_mode: "SYSTEM", theme_plate: "GREEN" }
  });
  mockUpdateUserSettings.mockImplementation(async (payload) => payload);

  render(
    <QueryClientProvider client={new QueryClient()}>
      <ThemeProvider>
        <ThemeConsumer />
      </ThemeProvider>
    </QueryClientProvider>
  );

  await waitFor(() => {
    expect(document.documentElement.dataset.themeMode).toBe("dark");
    expect(document.documentElement.dataset.themePlate).toBe("dark-emerald");
    expect(screen.getByText("SYSTEM:GREEN:DARK")).toBeInTheDocument();
  });

  screen.getByRole("button", { name: "speichern" }).click();

  await waitFor(() => {
    expect(mockUpdateUserSettings).toHaveBeenCalledWith({ theme_mode: "DARK", theme_plate: "RED" });
    expect(document.documentElement.dataset.themeMode).toBe("dark");
    expect(document.documentElement.dataset.themePlate).toBe("red");
  });
});

test("Theme provider supports legacy media query listeners", async () => {
  const addListener = vi.fn();
  const removeListener = vi.fn();
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: () => ({
      matches: false,
      media: "(prefers-color-scheme: dark)",
      onchange: null,
      addListener,
      removeListener,
      dispatchEvent: () => false
    })
  });

  mockUseUserSettings.mockReturnValue({
    data: { theme_mode: "SYSTEM", theme_plate: "BLUE" }
  });

  const { unmount } = render(
    <QueryClientProvider client={new QueryClient()}>
      <ThemeProvider>
        <ThemeConsumer />
      </ThemeProvider>
    </QueryClientProvider>
  );

  await waitFor(() => {
    expect(addListener).toHaveBeenCalled();
  });

  unmount();
  expect(removeListener).toHaveBeenCalled();
});
