import type { ThemeMode, ThemePlate, UserProfileDto, UserSettingsDto } from "@meinlager/types";
import type { UiLanguageMode } from "@/lib/i18n";

export type { ThemeMode };
export type ThemePalette = ThemePlate;
export type UserSettings = UserSettingsDto;
export type UserProfile = UserProfileDto;

export const defaultUserSettings: UserSettings = {
  theme_mode: "SYSTEM",
  theme_plate: "DEFAULT"
};

export const themeModeOptions: Array<{ value: ThemeMode }> = [{ value: "LIGHT" }, { value: "DARK" }, { value: "SYSTEM" }];

export const themePaletteOptions: Array<{ value: ThemePalette; cssValue: string; colorTokenPrefix: string }> = [
  { value: "DEFAULT", cssValue: "default", colorTokenPrefix: "yale-blue" },
  { value: "RED", cssValue: "red", colorTokenPrefix: "red" },
  { value: "ORANGE", cssValue: "flame-orange", colorTokenPrefix: "flame-orange" },
  { value: "YELLOW", cssValue: "dark-goldenrod", colorTokenPrefix: "dark-goldenrod" },
  { value: "GREEN", cssValue: "dark-emerald", colorTokenPrefix: "dark-emerald" },
  { value: "LILLA", cssValue: "indigo", colorTokenPrefix: "indigo" }
];

export const uiLanguageOptions: Array<{ value: UiLanguageMode }> = [{ value: "DE" }, { value: "EN" }, { value: "SYSTEM" }];

export function themePaletteToCssValue(themePalette: ThemePalette) {
  return themePaletteOptions.find((option) => option.value === themePalette)?.cssValue ?? "default";
}
