import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import { AppFrame } from "@/components/ui/app-frame";

const replaceMock = vi.fn();
const sessionState = vi.hoisted(() => ({
  session: null as any,
  isAuthenticated: false,
  isLoading: false
}));
const pathnameState = vi.hoisted(() => ({
  pathname: "/settings"
}));

vi.mock("next/navigation", () => ({
  usePathname: () => pathnameState.pathname,
  useRouter: () => ({ replace: replaceMock }),
  useSearchParams: () => new URLSearchParams()
}));

vi.mock("@/components/ui/session-provider", () => ({
  useSession: () => sessionState
}));

test("App frame redirects unauthenticated users to login", async () => {
  pathnameState.pathname = "/settings";
  sessionState.isAuthenticated = false;
  sessionState.session = null;
  replaceMock.mockClear();
  render(
    <AppFrame>
      <div>Geschützte Seite</div>
    </AppFrame>
  );

  expect(screen.getByText("Weiterleitung zum Login")).toBeInTheDocument();

  await waitFor(() => {
    expect(replaceMock).toHaveBeenCalledWith("/login?next=%2Fsettings");
  });
});

test("App frame allows public legal pages without redirect", async () => {
  pathnameState.pathname = "/impressum";
  sessionState.isAuthenticated = false;
  sessionState.session = null;
  replaceMock.mockClear();

  render(
    <AppFrame>
      <div>Impressum Inhalt</div>
    </AppFrame>
  );

  expect(screen.getByText("Impressum Inhalt")).toBeInTheDocument();

  await waitFor(() => {
    expect(replaceMock).not.toHaveBeenCalled();
  });
});

test("App frame redirects authenticated users with required password change", async () => {
  pathnameState.pathname = "/items";
  replaceMock.mockClear();
  sessionState.isAuthenticated = true;
  sessionState.session = {
    user: {
      id: "user-1",
      email: "admin@example.com",
      is_active: true,
      must_change_password: true
    },
    roles: [{ id: "role-1", name: "ADMINISTRATOR" }]
  };

  render(
    <AppFrame>
      <div>Artikel</div>
    </AppFrame>
  );

  expect(screen.getByText("Passwortwechsel erforderlich")).toBeInTheDocument();

  await waitFor(() => {
    expect(replaceMock).toHaveBeenCalledWith("/change-password?next=%2Fitems");
  });
});
