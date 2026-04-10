"use client";

import { createContext, ReactNode, useContext, useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { useSession } from "@/components/ui/session-provider";
import { updateUserSettings } from "@/features/settings/api";
import { defaultUserSettings, themePaletteToCssValue, type ThemeMode, type UserSettings } from "@/features/settings/types";
import { useUserSettings } from "@/features/settings/hooks";

type ThemeContextValue = {
  settings: UserSettings;
  resolvedMode: Exclude<ThemeMode, "SYSTEM">;
  isSaving: boolean;
  updateSettings: (next: UserSettings) => Promise<void>;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function getSystemMediaQuery() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return null;
  }

  return window.matchMedia("(prefers-color-scheme: dark)");
}

function subscribeToMediaChange(media: MediaQueryList, listener: () => void) {
  if (typeof media.addEventListener === "function") {
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }
  if (typeof media.addListener === "function") {
    media.addListener(listener);
    return () => media.removeListener(listener);
  }
  return () => undefined;
}

function resolveThemeMode(mode: ThemeMode) {
  if (mode === "SYSTEM") {
    return getSystemMediaQuery()?.matches ? "DARK" : "LIGHT";
  }

  return mode;
}

function applyThemeToDocument(settings: UserSettings) {
  const html = document.documentElement;
  const resolvedMode = resolveThemeMode(settings.theme_mode);
  html.dataset.themeMode = resolvedMode.toLowerCase();
  html.dataset.themePlate = themePaletteToCssValue(settings.theme_plate);
  html.style.colorScheme = resolvedMode.toLowerCase();
  return resolvedMode;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { isAuthenticated } = useSession();
  const { data } = useUserSettings(isAuthenticated);
  const [settings, setSettings] = useState<UserSettings>(defaultUserSettings);
  const [resolvedMode, setResolvedMode] = useState<"LIGHT" | "DARK">("LIGHT");

  useEffect(() => {
    setSettings(isAuthenticated ? data ?? defaultUserSettings : defaultUserSettings);
  }, [data, isAuthenticated]);

  useEffect(() => {
    const nextMode = applyThemeToDocument(settings);
    setResolvedMode(nextMode);

    if (settings.theme_mode !== "SYSTEM") {
      return undefined;
    }

    const media = getSystemMediaQuery();
    if (!media) {
      return undefined;
    }
    const listener = () => {
      const updatedMode = applyThemeToDocument(settings);
      setResolvedMode(updatedMode);
    };
    return subscribeToMediaChange(media, listener);
  }, [settings]);

  const mutation = useMutation({
    mutationFn: updateUserSettings,
    onSuccess: async (next) => {
      queryClient.setQueryData(["user-settings"], next);
      await queryClient.invalidateQueries({ queryKey: ["user-settings"] });
    }
  });

  const value = useMemo<ThemeContextValue>(
    () => ({
      settings,
      resolvedMode,
      isSaving: mutation.isPending,
      updateSettings: async (next) => {
        if (!isAuthenticated) {
          throw new Error("Authentication required.");
        }
        const previous = settings;
        setSettings(next);
        try {
          await mutation.mutateAsync(next);
        } catch (error) {
          setSettings(previous);
          if (previous) {
            applyThemeToDocument(previous);
            setResolvedMode(resolveThemeMode(previous.theme_mode));
          }
          throw error;
        }
      }
    }),
    [isAuthenticated, mutation, resolvedMode, settings]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useThemeSettings() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useThemeSettings must be used within ThemeProvider.");
  }
  return context;
}
