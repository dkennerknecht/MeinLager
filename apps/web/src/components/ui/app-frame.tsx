"use client";

import { ReactNode, useEffect, useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { AppShell } from "@/components/ui/app-shell";
import { useI18n } from "@/components/ui/i18n-provider";
import { useSession } from "@/components/ui/session-provider";

function FullscreenMessage({ message }: { message: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-10">
      <div className="max-w-md rounded-2xl border border-border bg-surface px-8 py-10 text-center shadow-panel">
        <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-accent">MeinLager</p>
        <h1 className="mt-4 text-2xl font-semibold text-ink">{message}</h1>
      </div>
    </div>
  );
}

export function AppFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isAuthenticated, isLoading, session } = useSession();
  const { t } = useI18n();
  const mustChangePassword = session?.user.must_change_password ?? false;

  const nextPath = useMemo(() => {
    if (!pathname) {
      return "/";
    }
    const queryString = searchParams.toString();
    return queryString ? `${pathname}?${queryString}` : pathname;
  }, [pathname, searchParams]);

  const isPublicRoute = pathname === "/login" || pathname === "/impressum" || pathname === "/datenschutz";
  const isChangePasswordRoute = pathname === "/change-password";

  useEffect(() => {
    if (isLoading) {
      return;
    }
    if (pathname === "/login" && isAuthenticated) {
      if (mustChangePassword) {
        router.replace(`/change-password?next=${encodeURIComponent(searchParams.get("next") || "/")}`);
        return;
      }
      const target = searchParams.get("next") || "/";
      router.replace(target);
      return;
    }
    if (!isPublicRoute && !isChangePasswordRoute && !isAuthenticated) {
      router.replace(`/login?next=${encodeURIComponent(nextPath)}`);
      return;
    }
    if (isAuthenticated && mustChangePassword && !isChangePasswordRoute) {
      router.replace(`/change-password?next=${encodeURIComponent(nextPath)}`);
      return;
    }
    if (isAuthenticated && !mustChangePassword && isChangePasswordRoute) {
      router.replace(searchParams.get("next") || "/");
    }
  }, [isAuthenticated, isLoading, isPublicRoute, isChangePasswordRoute, mustChangePassword, nextPath, pathname, router, searchParams]);

  if (isLoading) {
    return <FullscreenMessage message={t("frame.loadingSession")} />;
  }

  if (isPublicRoute) {
    if (pathname === "/login" && isAuthenticated) {
      return <FullscreenMessage message={t("frame.redirectingApp")} />;
    }
    return <>{children}</>;
  }

  if (isChangePasswordRoute) {
    if (!isAuthenticated) {
      return <FullscreenMessage message={t("frame.redirectingLogin")} />;
    }
    if (!mustChangePassword) {
      return <FullscreenMessage message={t("frame.redirectingApp")} />;
    }
    return <>{children}</>;
  }

  if (!isAuthenticated) {
    return <FullscreenMessage message={t("frame.redirectingLogin")} />;
  }

  if (mustChangePassword) {
    return <FullscreenMessage message="Passwortwechsel erforderlich" />;
  }

  return <AppShell>{children}</AppShell>;
}
