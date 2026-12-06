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
  fetchCaptureDraft: vi.fn(),
  saveCaptureEntry: vi.fn(),
  countCapturePhoto: vi.fn(),
  saveCaptureDraft: vi.fn(),
  saveCaptureDetail: vi.fn(),
  publishCaptureDraft: vi.fn(),
  discardCaptureDraft: vi.fn(),
}));

vi.mock("./api", async (importOriginal) => ({ ...await importOriginal<typeof import("./api")>(), ...api }));

const target = { kind: "drawer" as const, id: "drawer-a", label: "Werkstatt / A / Schublade 01", bins: [{ id: "bin-1", label: "Fach 1" }] };
const draft = { id: "photo-01", target, created_at: "2026-12-05T05:30:00Z", photo_url: null, published_at: null, published_item_id: null, detail_photo_limit: 4, detail_photo_urls: [] };
const cameraPhoto = new File(["photo"], "camera.heic", { type: "image/heic" });

function renderCapture(element: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{element}</QueryClientProvider>);
}

describe("iPhone quick capture", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    api.fetchCaptureTarget.mockResolvedValue(target);
    api.fetchCaptureDraft.mockResolvedValue(draft);
    api.fetchCaptureDrafts.mockResolvedValue({ drafts: [], has_more: false, ai_available: true });
    api.saveCaptureDraft.mockResolvedValue(draft);
    api.saveCaptureDetail.mockResolvedValue({ ...draft, detail_photo_urls: ["/uploads/capture/photo-01/detail.jpg"] });
  });

  it("uses the rear camera and saves multiple photos to the same scanned location", async () => {
    renderCapture(<CaptureSession id={target.id} kind={target.kind} />);
    const camera = await screen.findByLabelText("Artikelfoto aufnehmen");
    await screen.findByRole("checkbox", { name: /Titel und Angaben per KI vorschlagen/ });
    expect(camera).toHaveAttribute("capture", "environment");
    fireEvent.change(camera, { target: { files: [cameraPhoto] } });
    await screen.findByLabelText("Artikeltitel");
    fireEvent.change(screen.getByLabelText("Detailfoto hinzufügen"), { target: { files: [cameraPhoto] } });
    await screen.findByText(/1 von 4 Detailfotos/);
    expect(api.saveCaptureDetail.mock.calls[0][0]).toMatchObject({ draftId: draft.id, file: cameraPhoto });
    expect(api.saveCaptureDraft).toHaveBeenCalledTimes(1);
    api.saveCaptureEntry.mockResolvedValue(draft);
    fireEvent.click(screen.getByRole("button", { name: "Als Entwurf später fertigstellen" }));
    const next = await screen.findByLabelText("Nächsten Artikel fotografieren");
    fireEvent.click(screen.getByRole("checkbox", { name: /Titel und Angaben per KI vorschlagen/ }));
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
    fireEvent.change(await screen.findByLabelText("Artikelfoto aufnehmen"), { target: { files: [cameraPhoto] } });
    fireEvent.click(await screen.findByRole("button", { name: "Foto erneut speichern" }));
    await screen.findByText("1 Entwurf gespeichert.");
    expect(api.saveCaptureDraft.mock.calls[0][0]).toEqual(api.saveCaptureDraft.mock.calls[1][0]);
  });

  it("prefills confident suggestions and leaves unknown titles for manual entry", async () => {
    const drafts: CaptureDraft[] = [
      { ...draft, suggestion_status: "suggested", suggested_title: "WAGO-Klemme" },
      { ...draft, id: "other-photo", suggestion_status: "suggested", suggested_title: null,
        suggested_description: "OUT: 3,3 V / 3 A", detail_photo_urls: ["/uploads/capture/other-photo/detail.jpg"] },
    ];
    api.fetchCaptureDrafts.mockResolvedValue({ drafts, has_more: false, ai_available: true });
    api.publishCaptureDraft.mockResolvedValue({ item_id: "created-item" });
    renderCapture(<CaptureDraftList />);
    const [suggested, unknown] = await screen.findAllByRole("textbox", { name: "Artikeltitel" });
    expect(suggested).toHaveValue("WAGO-Klemme");
    expect(unknown).toHaveValue("");
    const [, info] = screen.getAllByRole("textbox", { name: "Artikelinformationen" });
    expect(info).toHaveValue("OUT: 3,3 V / 3 A");
    expect(screen.getByRole("link", { name: "Detailfoto 1 groß öffnen" })).toBeVisible();
    fireEvent.change(info, { target: { value: "Ausgang: 3,3 V" } });
    const [, submitUnknown] = screen.getAllByRole("button", { name: "Artikel speichern" });
    expect(submitUnknown).toBeDisabled();
    fireEvent.change(unknown, { target: { value: "Schalter" } });
    fireEvent.click(submitUnknown);
    await waitFor(() => expect(api.publishCaptureDraft).toHaveBeenCalledWith("other-photo", expect.objectContaining({ title: "Schalter", description: "Ausgang: 3,3 V" })));
  });

  it("counts a separate photo, saves to the chosen bin and stays on the capture page", async () => {
    api.countCapturePhoto.mockResolvedValue({ quantity: 4 });
    api.publishCaptureDraft.mockResolvedValue({ item_id: "created-item" });
    renderCapture(<CaptureSession id={target.id} kind={target.kind} />);
    fireEvent.change(await screen.findByLabelText("Artikelfoto aufnehmen"), { target: { files: [cameraPhoto] } });
    fireEvent.change(await screen.findByLabelText("Artikeltitel"), { target: { value: "Schalter" } });
    fireEvent.change(screen.getByLabelText("Artikelnummer"), { target: { value: "SW-04" } });
    fireEvent.change(screen.getByLabelText("Fach"), { target: { value: "bin-1" } });
    fireEvent.change(screen.getByLabelText("Foto für Stückzahl"), { target: { files: [cameraPhoto] } });
    fireEvent.click(await screen.findByRole("button", { name: "Vorschlag übernehmen (4)" }));
    expect(api.publishCaptureDraft).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Stückzahl")).toHaveValue("4");
    fireEvent.click(screen.getByRole("button", { name: "Artikel speichern" }));
    await screen.findByLabelText("Nächsten Artikel fotografieren");
    expect(api.publishCaptureDraft).toHaveBeenCalledWith("photo-01", expect.objectContaining({
      title: "Schalter", article_number: "SW-04", bin_id: "bin-1", quantity: 4,
    }));
    expect(screen.getByRole("link", { name: "Artikel öffnen" })).toHaveAttribute("href", "/items/created-item");
  });

  it("uses the preselected bin for the first article only", async () => {
    api.publishCaptureDraft.mockResolvedValue({ item_id: "created-item" });
    api.saveCaptureDraft.mockResolvedValueOnce(draft).mockResolvedValueOnce({ ...draft, id: "photo-02" });
    renderCapture(<CaptureSession id={target.id} initialBinId="bin-1" kind={target.kind} />);

    expect(await screen.findByText("Zielfach: Fach 1")).toBeVisible();
    fireEvent.change(screen.getByLabelText("Artikelfoto aufnehmen"), { target: { files: [cameraPhoto] } });
    fireEvent.change(await screen.findByLabelText("Artikeltitel"), { target: { value: "Schalter" } });
    expect(screen.getByLabelText("Fach")).toHaveValue("bin-1");
    fireEvent.click(screen.getByRole("button", { name: "Artikel speichern" }));
    fireEvent.change(await screen.findByLabelText("Nächsten Artikel fotografieren"), { target: { files: [cameraPhoto] } });

    expect(api.publishCaptureDraft).toHaveBeenCalledWith(draft.id, expect.objectContaining({ bin_id: "bin-1" }));
    expect(await screen.findByLabelText("Fach")).toHaveValue("");
  });

  it("does not select a bin that is missing from the capture target", async () => {
    renderCapture(<CaptureSession id={target.id} initialBinId="other-bin" kind={target.kind} />);

    expect(await screen.findByText(/Das gewählte Fach ist nicht verfügbar/)).toBeVisible();
    fireEvent.change(screen.getByLabelText("Artikelfoto aufnehmen"), { target: { files: [cameraPhoto] } });
    expect(await screen.findByLabelText("Fach")).toHaveValue("");
  });
});
