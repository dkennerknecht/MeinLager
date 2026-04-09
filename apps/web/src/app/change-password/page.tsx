"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { KeyRound, LogOut } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AnchoredErrorNotice } from "@/components/ui/anchored-error-notice";
import { SectionCard } from "@/components/ui/section-card";
import { useSession } from "@/components/ui/session-provider";
import type { SessionState } from "@/features/auth/types";
import { updatePassword } from "@/features/settings/api";

export default function ChangePasswordPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { logout } = useSession();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const target = useMemo(() => searchParams.get("next") || "/", [searchParams]);

  const passwordMutation = useMutation({
    mutationFn: updatePassword,
    onSuccess: async () => {
      queryClient.setQueryData<SessionState | null>(["session"], (current) =>
        current
          ? {
              ...current,
              user: {
                ...current.user,
                must_change_password: false
              }
            }
          : current
      );
      await queryClient.invalidateQueries({ queryKey: ["session"] });
      setErrorMessage(null);
      router.replace(target);
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  const handleSubmit = async () => {
    if (newPassword !== confirmPassword) {
      setErrorMessage("Die neuen Passwörter stimmen nicht überein.");
      return;
    }
    await passwordMutation.mutateAsync({ current_password: currentPassword, new_password: newPassword });
  };

  const handleLogout = async () => {
    await logout();
    router.replace("/login");
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-lg">
        <SectionCard
          icon={KeyRound}
          title="Passwort ändern"
          description="Für dieses Konto ist vor der weiteren Nutzung ein Passwortwechsel erforderlich."
          action={
            <Button className="bg-surface-strong text-ink hover:bg-surface" onClick={() => void handleLogout()} type="button">
              <LogOut className="h-4 w-4" />
              Abmelden
            </Button>
          }
        >
          <div className="grid gap-3">
            <Input autoComplete="current-password" onChange={(event) => setCurrentPassword(event.target.value)} placeholder="Aktuelles Passwort" type="password" value={currentPassword} />
            <Input autoComplete="new-password" onChange={(event) => setNewPassword(event.target.value)} placeholder="Neues Passwort" type="password" value={newPassword} />
            <Input
              autoComplete="new-password"
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="Neues Passwort bestätigen"
              type="password"
              value={confirmPassword}
            />
            <Button disabled={!currentPassword || !newPassword || !confirmPassword || passwordMutation.isPending} onClick={() => void handleSubmit()} type="button">
              Passwort speichern
            </Button>
          </div>
        </SectionCard>
      </div>
      <AnchoredErrorNotice message={errorMessage} />
    </div>
  );
}
