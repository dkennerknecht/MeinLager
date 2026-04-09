import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import { UploadDropzone } from "@/components/ui/upload-dropzone";

test("UploadDropzone renders the dropzone copy and forwards selected files", () => {
  const onFiles = vi.fn();
  const file = new File(["image"], "board.png", { type: "image/png" });

  render(
    <UploadDropzone
      footer="JPG, PNG, WebP oder AVIF, bis 10 MB pro Datei"
      label="Artikelbilder hochladen"
      multiple
      onFiles={onFiles}
    />
  );

  expect(screen.getByText("Dateien hier hineinziehen oder zum Auswählen klicken")).toBeInTheDocument();
  expect(screen.getByText("Artikelbilder hochladen")).toBeInTheDocument();
  expect(screen.getByText("JPG, PNG, WebP oder AVIF, bis 10 MB pro Datei")).toBeInTheDocument();

  fireEvent.change(screen.getByLabelText("Artikelbilder hochladen"), {
    target: { files: [file] }
  });

  expect(onFiles).toHaveBeenCalledWith([file]);
});
