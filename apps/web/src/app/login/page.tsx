"use client";

import { FormEvent, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { LogIn } from "lucide-react";

import { useI18n } from "@/components/ui/i18n-provider";
import { AnchoredErrorNotice } from "@/components/ui/anchored-error-notice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSession } from "@/components/ui/session-provider";

export default function LoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login, isLoading } = useSession();
  const { t } = useI18n();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const target = useMemo(() => searchParams.get("next") || "/", [searchParams]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      await login({ email, password });
      setErrorMessage(null);
      router.replace(target);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : t("login.failed"));
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="rounded-[28px] border border-border bg-surface p-6 shadow-panel sm:p-8">
          <div className="mb-8">
            <div className="flex items-center gap-4">
              <span className="overflow-hidden rounded-2xl border border-border bg-surface-strong p-2 shadow-sm">
                <Image alt="MeinLager Logo" className="h-12 w-12" height={48} priority src="/meinlager-logo.svg" width={48} />
              </span>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-accent">Login</p>
                <h1 className="text-4xl font-bold tracking-tight text-ink">{t("login.title")}</h1>
              </div>
            </div>
          </div>

          <form className="space-y-5" onSubmit={handleSubmit}>
            <label className="block space-y-2">
              <span className="text-sm font-medium text-ink">{t("login.email")}</span>
              <Input autoComplete="email" onChange={(event) => setEmail(event.target.value)} placeholder={t("login.emailPlaceholder")} required type="email" value={email} />
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-medium text-ink">{t("login.password")}</span>
              <Input
                autoComplete="current-password"
                onChange={(event) => setPassword(event.target.value)}
                placeholder={t("login.passwordPlaceholder")}
                required
                type="password"
                value={password}
              />
            </label>

            <Button className="w-full py-3 text-base" disabled={isLoading} type="submit">
              <LogIn className="h-4 w-4" />
              {isLoading ? t("login.loading") : t("login.submit")}
            </Button>
          </form>

          <div className="mt-8 flex items-center justify-between gap-3 border-t border-border pt-5 text-xs text-ink/55">
            <Link className="font-medium text-accent-strong transition hover:text-accent" href="/">
              {t("login.home")}
            </Link>
            <a
              className="font-medium text-accent-strong transition hover:text-accent"
              href="https://github.com/dkennerknecht/MeinLager"
              rel="noreferrer"
              target="_blank"
            >
              {t("login.repo")}
            </a>
          </div>
        </div>
      </div>
      <AnchoredErrorNotice message={errorMessage} />
    </div>
  );
}
