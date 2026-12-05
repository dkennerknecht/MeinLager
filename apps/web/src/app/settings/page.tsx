"use client";

import Image from "next/image";
import { useState } from "react";
import { KeyRound, Palette, UserCircle2 } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { UploadDropzone } from "@/components/ui/upload-dropzone";
import { useI18n } from "@/components/ui/i18n-provider";
import { DataRow } from "@/components/ui/data-row";
import { Input } from "@/components/ui/input";
import { AnchoredErrorNotice } from "@/components/ui/anchored-error-notice";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatusPill } from "@/components/ui/status-pill";
import { useThemeSettings } from "@/components/ui/theme-provider";
import { uploadUserAvatar, updatePassword } from "@/features/settings/api";
import { useUserProfile } from "@/features/settings/hooks";
import { themeModeOptions, themePaletteOptions, uiLanguageOptions, type ThemeMode, type ThemePalette } from "@/features/settings/types";
import { getApiUrl } from "@/lib/env";
import type { UiLanguageMode } from "@/lib/i18n";

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const { settings, updateSettings, isSaving } = useThemeSettings();
  const { data: profile } = useUserProfile();
  const { languageMode, setLanguageMode, t } = useI18n();
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const avatarMutation = useMutation({
    mutationFn: uploadUserAvatar,
    onSuccess: async () => {
      setStatusMessage("Avatar gespeichert.");
      setErrorMessage(null);
      await queryClient.invalidateQueries({ queryKey: ["user-profile"] });
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  const passwordMutation = useMutation({
    mutationFn: updatePassword,
    onSuccess: async () => {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setStatusMessage("Passwort aktualisiert.");
      setErrorMessage(null);
      await queryClient.invalidateQueries({ queryKey: ["user-profile"] });
      await queryClient.invalidateQueries({ queryKey: ["session"] });
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  const handleThemeModeChange = async (themeMode: ThemeMode) => {
    try {
      await updateSettings({ ...settings, theme_mode: themeMode });
      setStatusMessage(t("settings.savedTheme"));
      setErrorMessage(null);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : t("settings.failedTheme"));
    }
  };

  const handlePaletteChange = async (themePalette: ThemePalette) => {
    try {
      await updateSettings({ ...settings, theme_plate: themePalette });
      setStatusMessage(t("settings.savedPlate"));
      setErrorMessage(null);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : t("settings.failedPlate"));
    }
  };

  const handleLanguageChange = (next: UiLanguageMode) => {
    setLanguageMode(next);
    setStatusMessage(t("settings.savedLanguage"));
    setErrorMessage(null);
  };

  const handlePasswordSubmit = async () => {
    if (newPassword !== confirmPassword) {
      setErrorMessage("Die neuen Passwörter stimmen nicht überein.");
      return;
    }
    try {
      await passwordMutation.mutateAsync({ current_password: currentPassword, new_password: newPassword });
    } catch {
      // handled in mutation
    }
  };

  const themeModeLabel = (value: ThemeMode) =>
    value === "LIGHT" ? t("settings.mode.light") : value === "DARK" ? t("settings.mode.dark") : t("settings.mode.system");
  const themeModeDescription = (value: ThemeMode) =>
    value === "LIGHT"
      ? t("settings.mode.lightDescription")
      : value === "DARK"
        ? t("settings.mode.darkDescription")
        : t("settings.mode.systemDescription");

  const themePaletteLabel = (value: ThemePalette) =>
    ({
      DEFAULT: t("settings.plate.default"),
      RED: t("settings.plate.red"),
      ORANGE: t("settings.plate.orange"),
      YELLOW: t("settings.plate.yellow"),
      GREEN: t("settings.plate.green"),
      LILLA: t("settings.plate.lilla")
    })[value];

  const languageLabel = (value: UiLanguageMode) =>
    value === "DE" ? t("settings.language.de") : value === "EN" ? t("settings.language.en") : t("settings.language.system");
  const languageDescription = (value: UiLanguageMode) =>
    value === "DE"
      ? t("settings.language.deDescription")
      : value === "EN"
        ? t("settings.language.enDescription")
        : t("settings.language.systemDescription");

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("settings.title")}
        subtitle={t("settings.subtitle")}
        description={t("settings.description")}
        meta={[profile?.email || "", `${t("settings.plates")}: ${themePaletteLabel(settings.theme_plate)}`].filter(Boolean)}
      />
      {statusMessage ? <p className="rounded-xl border border-success/40 bg-success-soft px-4 py-3 text-sm text-success">{statusMessage}</p> : null}

      <div className="grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
        <SectionCard icon={UserCircle2} title="Profil">
          <div className="space-y-4">
            <div className="flex items-center gap-4 rounded-xl border border-border bg-surface-strong p-4">
              <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border border-border bg-surface">
                {profile?.avatar_url ? (
                  <Image alt="Avatar" className="h-full w-full object-cover" height={80} src={getApiUrl(profile.avatar_url)} unoptimized width={80} />
                ) : (
                  <span className="text-2xl font-semibold text-accent">{(profile?.email || "ML").slice(0, 1).toUpperCase()}</span>
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate text-base font-semibold text-ink">{profile?.email || "MeinLager"}</p>
                <p className="text-sm text-ink/58">Lokaler Benutzer</p>
              </div>
            </div>
            <UploadDropzone
              accept="image/jpeg,image/png,image/webp,image/avif"
              label="Avatar hochladen"
              onFile={(file) => {
                void avatarMutation.mutateAsync(file);
              }}
            />
          </div>
        </SectionCard>

        <SectionCard description={t("settings.appearanceDescription")} icon={Palette} title={t("settings.appearance")}>
          <div className="space-y-3">
            {themeModeOptions.map((option) => (
              <DataRow
                action={
                  <button
                    aria-label={`${t("settings.appearance")} ${themeModeLabel(option.value)} auswählen`}
                    className="rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-medium disabled:opacity-50"
                    disabled={settings.theme_mode === option.value || isSaving}
                    onClick={() => void handleThemeModeChange(option.value)}
                    type="button"
                  >
                    {settings.theme_mode === option.value ? t("common.active") : t("common.select")}
                  </button>
                }
                description={themeModeDescription(option.value)}
                key={option.value}
                meta={<StatusPill tone={settings.theme_mode === option.value ? "accent" : "neutral"}>{themeModeLabel(option.value)}</StatusPill>}
                title={themeModeLabel(option.value)}
              />
            ))}
          </div>
        </SectionCard>

        <SectionCard description={t("settings.platesDescription")} icon={Palette} title={t("settings.plates")}>
          <div className="grid gap-3 md:grid-cols-2">
            {themePaletteOptions.map((option) => (
              <button
                aria-label={`${t("settings.plates")} ${themePaletteLabel(option.value)} auswählen`}
                className="rounded-xl border border-border bg-surface-strong p-4 text-left transition hover:border-accent/35 hover:bg-surface"
                disabled={isSaving}
                key={option.value}
                onClick={() => void handlePaletteChange(option.value)}
                type="button"
              >
                <div className="mb-3 flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-ink">{themePaletteLabel(option.value)}</p>
                  <StatusPill tone={settings.theme_plate === option.value ? "accent" : "neutral"}>
                    {settings.theme_plate === option.value ? t("common.active") : t("settings.plate.preset")}
                  </StatusPill>
                </div>
                <div className="flex gap-2">
                  <span className="h-8 w-8 rounded-full border border-border" style={{ backgroundColor: `var(--color-${option.colorTokenPrefix}-500)` }} />
                  <span className="h-8 w-8 rounded-full border border-border" style={{ backgroundColor: `var(--color-${option.colorTokenPrefix}-300)` }} />
                  <span className="h-8 w-8 rounded-full border border-border" style={{ backgroundColor: `var(--color-${option.colorTokenPrefix}-800)` }} />
                </div>
              </button>
            ))}
          </div>
        </SectionCard>
      </div>

      <div className="grid gap-4 xl:grid-cols-[0.95fr_1.05fr]">
        <SectionCard icon={KeyRound} title="Passwort">
          <div className="grid gap-3">
            <Input onChange={(event) => setCurrentPassword(event.target.value)} placeholder="Aktuelles Passwort" type="password" value={currentPassword} />
            <Input onChange={(event) => setNewPassword(event.target.value)} placeholder="Neues Passwort" type="password" value={newPassword} />
            <Input onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Neues Passwort bestätigen" type="password" value={confirmPassword} />
            <button
              className="rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-accent-contrast shadow-sm disabled:opacity-50"
              disabled={!currentPassword || !newPassword || !confirmPassword || passwordMutation.isPending}
              onClick={() => void handlePasswordSubmit()}
              type="button"
            >
              Passwort speichern
            </button>
          </div>
        </SectionCard>

        <SectionCard icon={Palette} title={t("settings.languageTitle")}>
          <div className="space-y-3">
            {uiLanguageOptions.map((option) => (
              <DataRow
                action={
                  <button
                    aria-label={`${t("settings.languageTitle")} ${languageLabel(option.value)} auswählen`}
                    className="rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-medium disabled:opacity-50"
                    disabled={languageMode === option.value}
                    onClick={() => handleLanguageChange(option.value)}
                    type="button"
                  >
                    {languageMode === option.value ? t("common.active") : t("common.select")}
                  </button>
                }
                key={option.value}
                meta={<StatusPill tone={languageMode === option.value ? "accent" : "neutral"}>{languageLabel(option.value)}</StatusPill>}
                description={languageDescription(option.value)}
                title={languageLabel(option.value)}
              />
            ))}
          </div>
        </SectionCard>
      </div>
      <AnchoredErrorNotice message={errorMessage} />
    </div>
  );
}
