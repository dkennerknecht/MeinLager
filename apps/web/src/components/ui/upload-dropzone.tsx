"use client";

import { ChangeEvent, DragEvent, useId, useState } from "react";

import { Upload } from "lucide-react";

import { useI18n } from "@/components/ui/i18n-provider";
import { cn } from "@/lib/utils";

type UploadDropzoneProps = {
  label: string;
  title?: string;
  footer?: string;
  onFile?: (file: File) => void;
  onFiles?: (files: File[]) => void;
  multiple?: boolean;
  accept?: string;
  className?: string;
};

export function UploadDropzone({
  label,
  title,
  footer,
  onFile,
  onFiles,
  multiple = false,
  accept,
  className
}: UploadDropzoneProps) {
  const { t } = useI18n();
  const inputId = useId();
  const [isDragging, setIsDragging] = useState(false);
  const defaultTitle = multiple ? t("upload.drop.multiple") : t("upload.drop.single");

  const handleFiles = (files: File[]) => {
    if (!files.length) {
      return;
    }
    if (multiple && onFiles) {
      onFiles(files);
      return;
    }
    const file = files[0];
    if (file && onFile) {
      onFile(file);
      return;
    }
    if (file && onFiles) {
      onFiles([file]);
    }
  };

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    handleFiles(Array.from(event.target.files ?? []));
    event.target.value = "";
  };

  return (
    <label
      className={cn(
        "group flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-6 py-8 text-center transition",
        isDragging
          ? "border-accent bg-accent/8"
          : "border-accent/45 bg-surface-strong hover:border-accent/70 hover:bg-surface",
        className
      )}
      htmlFor={inputId}
      onDragEnter={(event: DragEvent<HTMLLabelElement>) => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(event: DragEvent<HTMLLabelElement>) => {
        event.preventDefault();
        setIsDragging(false);
      }}
      onDragOver={(event: DragEvent<HTMLLabelElement>) => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDrop={(event: DragEvent<HTMLLabelElement>) => {
        event.preventDefault();
        setIsDragging(false);
        handleFiles(Array.from(event.dataTransfer.files ?? []));
      }}
    >
      <input
        accept={accept}
        aria-label={label}
        className="sr-only"
        id={inputId}
        multiple={multiple}
        onChange={handleChange}
        type="file"
      />
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-border bg-surface text-ink/72 transition group-hover:border-accent/45 group-hover:text-accent">
        <Upload className="h-6 w-6" />
      </div>
      <div className="space-y-1">
        <p className="text-base font-medium text-ink">{title ?? defaultTitle}</p>
        <p className="text-sm text-ink/62">{label}</p>
        {footer ? <p className="pt-2 text-xs text-ink/52">{footer}</p> : null}
      </div>
    </label>
  );
}
