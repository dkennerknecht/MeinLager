import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiRequestError } from "@/lib/api";
import type { CaptureDraft } from "./api";
import { CaptureDraftList } from "./capture-draft-list";
import { CaptureSession } from "./capture-session";

const api = vi.hoisted(() => ({
  fetchCaptureDrafts: vi.fn(),
  fetchCaptureTarget: vi.fn(),
  saveCaptureDraft: vi.fn(),
  publishCaptureDraft: vi.fn(),
  discardCaptureDraft: vi.fn(),
}));

vi.mock("./api", async (importOriginal) => ({ ...await importOriginal<typeof import("./api")>(), ...api }));

const target = { kind: "drawer" as const, id: "drawer-a", label: "Werkstatt / A / Schublade 01" };
const draft = { id: "photo-01", target, created_at: "2026-12-05T05:30:00Z", photo_url: null, published_at: null, published_item_id: null };
const cameraPhoto = new File(["photo"], "camera.heic", { type: "image/heic" });

function renderCapture(element: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{element}</QueryClientProvider>);
}

describe("iPhone quick capture", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    api.fetchCaptureTarget.mockResolvedValue(target);
    api.fetchCaptureDrafts.mockResolvedValue({ drafts: [], has_more: false, ai_available: true });
    api.saveCaptureDraft.mockResolvedValue(draft);
  });

  it("uses the rear camera and saves multiple photos to the same scanned location", async () => {
    renderCapture(<CaptureSession id={target.id} kind={target.kind} />);
    const camera = await screen.findByLabelText("Foto aufnehmen");
    await screen.findByRole("checkbox", { name: /KI-Titel vorschlagen/ });
    expect(camera).toHaveAttribute("capture", "environment");
    fireEvent.change(camera, { target: { files: [cameraPhoto] } });
    const next = await screen.findByLabelText("Nächsten Artikel fotografieren");
    fireEvent.click(screen.getByRole("checkbox", { name: /KI-Titel vorschlagen/ }));
    fireEvent.change(next, { target: { files: [cameraPhoto] } });
    await screen.findByText("2 Entwürfe gespeichert.");
    const [[first], [second]] = api.saveCaptureDraft.mock.calls;
    expect(first).toMatchObject({ file: cameraPhoto, target, analyze: true });
    expect(second).toMatchObject({ file: cameraPhoto, target, analyze: false });
    expect(first.id).not.toBe(second.id);
  });

  it("retries a failed upload with the same capture ID", async () => {
    api.saveCaptureDraft.mockRejectedValueOnce(new ApiRequestError("Verbindung unterbrochen", 503));
    renderCapture(<CaptureSession id={target.id} kind={target.kind} />);
    fireEvent.change(await screen.findByLabelText("Foto aufnehmen"), { target: { files: [cameraPhoto] } });
    fireEvent.click(await screen.findByRole("button", { name: "Foto erneut speichern" }));
    await screen.findByText("1 Entwurf gespeichert.");
    expect(api.saveCaptureDraft.mock.calls[0][0]).toEqual(api.saveCaptureDraft.mock.calls[1][0]);
  });

  it("prefills confident suggestions and leaves unknown titles for manual entry", async () => {
    const drafts: CaptureDraft[] = [
      { ...draft, suggestion_status: "suggested", suggested_title: "WAGO-Klemme" },
      { ...draft, id: "other-photo", suggestion_status: "unknown", suggested_title: null },
    ];
    api.fetchCaptureDrafts.mockResolvedValue({ drafts, has_more: false, ai_available: true });
    api.publishCaptureDraft.mockResolvedValue({ item_id: "created-item" });
    renderCapture(<CaptureDraftList />);
    const [suggested, unknown] = await screen.findAllByRole("textbox", { name: "Artikeltitel" });
    expect(suggested).toHaveValue("WAGO-Klemme");
    expect(unknown).toHaveValue("");
    const [, submitUnknown] = screen.getAllByRole("button", { name: "Artikel anlegen" });
    expect(submitUnknown).toBeDisabled();
    fireEvent.change(unknown, { target: { value: "Schalter" } });
    fireEvent.click(submitUnknown);
    await waitFor(() => expect(api.publishCaptureDraft).toHaveBeenCalledWith("other-photo", "Schalter"));
  });
});
