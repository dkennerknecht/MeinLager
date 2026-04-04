"use client";

import { ChangeEvent } from "react";

import { Card } from "@/components/ui/card";

export function UploadDropzone({ label, onFile }: { label: string; onFile?: (file: File) => void }) {
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file && onFile) {
      onFile(file);
    }
  };

  return (
    <Card className="border-dashed">
      <label className="block cursor-pointer text-sm text-ink/70">
        {label}
        <input className="mt-3 block w-full text-sm" type="file" onChange={handleChange} />
      </label>
    </Card>
  );
}
