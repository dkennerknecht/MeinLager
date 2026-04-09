import React from "react";
import { render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import LoginPage from "@/app/login/page";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams()
}));

vi.mock("@/components/ui/session-provider", () => ({
  useSession: () => ({
    login: vi.fn(),
    isLoading: false
  })
}));

test("Login page renders local login form", () => {
  render(<LoginPage />);

  expect(screen.getByRole("heading", { name: "MeinLager" })).toBeInTheDocument();
  expect(screen.getByLabelText("E-Mail")).toBeInTheDocument();
  expect(screen.getByLabelText("Passwort")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Anmelden" })).toBeInTheDocument();
});
