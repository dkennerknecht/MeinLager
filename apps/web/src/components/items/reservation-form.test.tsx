import React from "react";
import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";

import { ReservationForm } from "@/components/items/reservation-form";

test("ReservationForm renders", () => {
  render(<ReservationForm />);
  expect(screen.getByPlaceholderText("Menge")).toBeInTheDocument();
  expect(screen.getByText("Reservieren")).toBeInTheDocument();
});
