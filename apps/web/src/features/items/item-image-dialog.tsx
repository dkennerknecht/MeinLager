"use client";

import Image from "next/image";
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useRef } from "react";

type Props = {
  src: string;
  alt: string;
  zoom: number;
  onZoomChange: (zoom: number) => void;
  onClose: () => void;
  onPrevious: () => void;
  onNext: () => void;
};

const iconButton = "rounded-full border border-border bg-surface-strong p-2 text-ink disabled:opacity-40";

export function ItemImageDialog({ src, alt, zoom, onZoomChange, onClose, onPrevious, onNext }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      aria-label="Artikelbild"
      className="m-auto w-[calc(100%-2rem)] max-w-6xl rounded-3xl border border-border bg-surface p-4 text-ink shadow-panel backdrop:bg-black/70"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          const bounds = event.currentTarget.getBoundingClientRect();
          if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) {
            onClose();
          }
        }
      }}
      ref={ref}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button aria-label="Vorheriges Bild" className={iconButton} onClick={onPrevious} type="button"><ChevronLeft size={16} /></button>
          <button aria-label="Nächstes Bild" className={iconButton} onClick={onNext} type="button"><ChevronRight size={16} /></button>
        </div>
        <div className="flex items-center gap-2">
          <button aria-label="Verkleinern" className={iconButton} disabled={zoom <= 1} onClick={() => onZoomChange(Math.max(1, zoom - 0.25))} type="button"><ZoomOut size={16} /></button>
          <button aria-label="Vergrößern" className={iconButton} disabled={zoom >= 3} onClick={() => onZoomChange(Math.min(3, zoom + 0.25))} type="button"><ZoomIn size={16} /></button>
          <button aria-label="Bild schließen" className={iconButton} onClick={onClose} type="button"><X size={16} /></button>
        </div>
      </div>
      <div className="max-h-[72vh] overflow-auto rounded-3xl border border-border bg-surface-strong">
        <div className="relative min-h-[58vh]" style={{ width: `${zoom * 100}%`, height: `${zoom * 58}vh` }}>
          <Image alt={alt} className="object-contain" fill sizes="90vw" src={src} unoptimized />
        </div>
      </div>
    </dialog>
  );
}
