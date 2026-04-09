"use client";

import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Plus, ShieldCheck, UserCog, UserX } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AnchoredErrorNotice } from "@/components/ui/anchored-error-notice";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatusPill } from "@/components/ui/status-pill";
import { useSession } from "@/components/ui/session-provider";
import { activateAdminUser, createAdminUser, deactivateAdminUser, resetAdminUserPassword, updateAdminUser } from "@/features/users/api";
import { useAdminUsers } from "@/features/users/hooks";
import type { AdminUser } from "@/features/users/types";
import { getRoleLabel, isAdmin } from "@/lib/roles";

const roleOptions = [
  { value: "VIEWER", label: "Leser", description: "Nur Ansicht" },
  { value: "EDITOR", label: "Mitarbeiter", description: "Artikel und Bestandsvorgaenge" },
  { value: "ADMINISTRATOR", label: "Administrator", description: "System- und Benutzerverwaltung" }
] as const;

const inputClassName = "w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-hidden transition focus:border-accent/45 focus:bg-surface-strong";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export default function AdminUsersPage() {
  const queryClient = useQueryClient();
  const { session } = useSession();
  const { data } = useAdminUsers(isAdmin(session));
  const users = useMemo(() => data ?? [], [data]);
  const currentUserId = session?.user.id;
  const activeAdminCount = users.filter((user) => user.is_active && user.role_name === "ADMINISTRATOR").length;

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [createEmail, setCreateEmail] = useState("");
  const [createPassword, setCreatePassword] = useState("");
  const [createRole, setCreateRole] = useState<"VIEWER" | "EDITOR" | "ADMINISTRATOR">("VIEWER");
  const [createMustChangePassword, setCreateMustChangePassword] = useState(true);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editingEmail, setEditingEmail] = useState("");
  const [editingRole, setEditingRole] = useState<"VIEWER" | "EDITOR" | "ADMINISTRATOR">("VIEWER");
  const [passwordUserId, setPasswordUserId] = useState<string | null>(null);
  const [passwordValue, setPasswordValue] = useState("");
  const [passwordMustChange, setPasswordMustChange] = useState(true);

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["admin-users"] });
    await queryClient.invalidateQueries({ queryKey: ["session"] });
  };

  const createMutation = useMutation({
    mutationFn: createAdminUser,
    onSuccess: async () => {
      setCreateEmail("");
      setCreatePassword("");
      setCreateRole("VIEWER");
      setCreateMustChangePassword(true);
      setStatusMessage("Benutzer angelegt.");
      setErrorMessage(null);
      await refresh();
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: { email: string; role_name: "VIEWER" | "EDITOR" | "ADMINISTRATOR" } }) => updateAdminUser(id, payload),
    onSuccess: async () => {
      setEditingUserId(null);
      setStatusMessage("Benutzer aktualisiert.");
      setErrorMessage(null);
      await refresh();
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  const activateMutation = useMutation({
    mutationFn: activateAdminUser,
    onSuccess: async () => {
      setStatusMessage("Benutzer aktiviert.");
      setErrorMessage(null);
      await refresh();
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  const deactivateMutation = useMutation({
    mutationFn: deactivateAdminUser,
    onSuccess: async () => {
      setStatusMessage("Benutzer deaktiviert.");
      setErrorMessage(null);
      await refresh();
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  const resetPasswordMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: { new_password: string; must_change_password: boolean } }) => resetAdminUserPassword(id, payload),
    onSuccess: async () => {
      setPasswordUserId(null);
      setPasswordValue("");
      setPasswordMustChange(true);
      setStatusMessage("Passwort gesetzt.");
      setErrorMessage(null);
      await refresh();
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  const startEdit = (user: AdminUser) => {
    setEditingUserId(user.id);
    setEditingEmail(user.email);
    setEditingRole((user.role_name ?? "VIEWER") as "VIEWER" | "EDITOR" | "ADMINISTRATOR");
    setPasswordUserId(null);
    setErrorMessage(null);
  };

  const startPasswordReset = (user: AdminUser) => {
    setPasswordUserId(user.id);
    setPasswordValue("");
    setPasswordMustChange(true);
    setEditingUserId(null);
    setErrorMessage(null);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Benutzer"
        subtitle="Admin"
        description="Lokale Benutzer, Rollen und Passwortwechsel verwalten."
        meta={[`${users.length} Benutzer`, `${activeAdminCount} aktive Admins`]}
      />
      {statusMessage ? <p className="rounded-xl border border-success/40 bg-success-soft px-4 py-3 text-sm text-success">{statusMessage}</p> : null}
      <AnchoredErrorNotice message={errorMessage} />

      <div className="grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
        <SectionCard icon={Plus} title="Benutzer anlegen" description="Lokalen Benutzer mit Startpasswort und Rolle anlegen.">
          <div className="grid gap-3">
            <Input onChange={(event) => setCreateEmail(event.target.value)} placeholder="name@firma.de" type="email" value={createEmail} />
            <Input onChange={(event) => setCreatePassword(event.target.value)} placeholder="Startpasswort" type="password" value={createPassword} />
            <select className={inputClassName} onChange={(event) => setCreateRole(event.target.value as "VIEWER" | "EDITOR" | "ADMINISTRATOR")} value={createRole}>
              {roleOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label} - {option.description}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-3 rounded-xl border border-border bg-surface-strong px-4 py-3 text-sm text-ink">
              <input checked={createMustChangePassword} onChange={(event) => setCreateMustChangePassword(event.target.checked)} type="checkbox" />
              Passwortwechsel beim ersten Login erzwingen
            </label>
            <Button
              disabled={!createEmail || createPassword.length < 8 || createMutation.isPending}
              onClick={() =>
                createMutation.mutate({
                  email: createEmail,
                  password: createPassword,
                  role_name: createRole,
                  must_change_password: createMustChangePassword,
                  is_active: true
                })
              }
              type="button"
            >
              <Plus className="h-4 w-4" />
              Benutzer anlegen
            </Button>
          </div>
        </SectionCard>

        <SectionCard icon={UserCog} title="Lokale Benutzer" description="Rolle, Aktivstatus und Passwortwechsel je Benutzer verwalten.">
          <div className="space-y-3">
            {users.map((user) => {
              const isEditing = editingUserId === user.id;
              const isResettingPassword = passwordUserId === user.id;
              const isCurrentUser = user.id === currentUserId;

              return (
                <div className="space-y-3 rounded-xl border border-border bg-surface-strong p-4" key={user.id}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-2">
                      <p className="truncate text-base font-semibold text-ink">{user.email}</p>
                      <div className="flex flex-wrap gap-2">
                        <StatusPill tone={user.is_active ? "success" : "neutral"}>{user.is_active ? "Aktiv" : "Inaktiv"}</StatusPill>
                        <StatusPill tone={user.role_name === "ADMINISTRATOR" ? "accent" : "neutral"}>{getRoleLabel(user.role_name ?? "VIEWER")}</StatusPill>
                        {user.must_change_password ? <StatusPill tone="warning">Passwortwechsel offen</StatusPill> : null}
                        {isCurrentUser ? <StatusPill tone="accent">Aktuelle Session</StatusPill> : null}
                      </div>
                      <p className="text-xs text-ink/58">Erstellt am {formatDate(user.created_at)}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button className="bg-surface px-3 py-2 text-ink hover:bg-surface" onClick={() => startEdit(user)} type="button">
                        <ShieldCheck className="h-4 w-4" />
                        Bearbeiten
                      </Button>
                      <Button className="bg-surface px-3 py-2 text-ink hover:bg-surface" onClick={() => startPasswordReset(user)} type="button">
                        <KeyRound className="h-4 w-4" />
                        Passwort setzen
                      </Button>
                      {user.is_active ? (
                        <Button className="bg-surface px-3 py-2 text-ink hover:bg-surface" onClick={() => deactivateMutation.mutate(user.id)} type="button">
                          <UserX className="h-4 w-4" />
                          Deaktivieren
                        </Button>
                      ) : (
                        <Button className="bg-surface px-3 py-2 text-ink hover:bg-surface" onClick={() => activateMutation.mutate(user.id)} type="button">
                          <ShieldCheck className="h-4 w-4" />
                          Aktivieren
                        </Button>
                      )}
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="grid gap-3 rounded-xl border border-border bg-surface p-4">
                      <Input onChange={(event) => setEditingEmail(event.target.value)} placeholder="E-Mail" type="email" value={editingEmail} />
                      <select className={inputClassName} onChange={(event) => setEditingRole(event.target.value as "VIEWER" | "EDITOR" | "ADMINISTRATOR")} value={editingRole}>
                        {roleOptions.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label} - {option.description}
                          </option>
                        ))}
                      </select>
                      <div className="flex gap-2">
                        <Button
                          disabled={!editingEmail || updateMutation.isPending}
                          onClick={() => updateMutation.mutate({ id: user.id, payload: { email: editingEmail, role_name: editingRole } })}
                          type="button"
                        >
                          Speichern
                        </Button>
                        <Button className="bg-surface px-4 py-2.5 text-ink hover:bg-surface" onClick={() => setEditingUserId(null)} type="button">
                          Abbrechen
                        </Button>
                      </div>
                    </div>
                  ) : null}

                  {isResettingPassword ? (
                    <div className="grid gap-3 rounded-xl border border-border bg-surface p-4">
                      <Input onChange={(event) => setPasswordValue(event.target.value)} placeholder="Neues Passwort" type="password" value={passwordValue} />
                      <label className="flex items-center gap-3 rounded-xl border border-border bg-surface-strong px-4 py-3 text-sm text-ink">
                        <input checked={passwordMustChange} onChange={(event) => setPasswordMustChange(event.target.checked)} type="checkbox" />
                        Passwortwechsel beim nächsten Login erzwingen
                      </label>
                      <div className="flex gap-2">
                        <Button
                          disabled={passwordValue.length < 8 || resetPasswordMutation.isPending}
                          onClick={() => resetPasswordMutation.mutate({ id: user.id, payload: { new_password: passwordValue, must_change_password: passwordMustChange } })}
                          type="button"
                        >
                          Passwort speichern
                        </Button>
                        <Button className="bg-surface px-4 py-2.5 text-ink hover:bg-surface" onClick={() => setPasswordUserId(null)} type="button">
                          Abbrechen
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
            {!users.length ? <p className="text-sm text-ink/58">Noch keine lokalen Benutzer vorhanden.</p> : null}
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
