"use client";

import { useEffect, useMemo, useState } from "react";

type AnchorPoint = {
  x: number;
  y: number;
};

export function AnchoredErrorNotice({ message }: { message?: string | null }) {
  const [anchor, setAnchor] = useState<AnchorPoint | null>(null);

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      setAnchor({ x: event.clientX, y: event.clientY });
    };

    window.addEventListener("pointerdown", handlePointerDown, true);
    return () => window.removeEventListener("pointerdown", handlePointerDown, true);
  }, []);

  const style = useMemo(() => {
    if (!anchor) {
      return { left: "50%", bottom: "1rem", transform: "translateX(-50%)" } as const;
    }
    const maxX = typeof window !== "undefined" ? Math.max(24, window.innerWidth - 24) : anchor.x;
    const maxY = typeof window !== "undefined" ? Math.max(24, window.innerHeight - 24) : anchor.y;
    return {
      left: `${Math.min(maxX, Math.max(24, anchor.x))}px`,
      top: `${Math.min(maxY, Math.max(24, anchor.y + 14))}px`,
      transform: "translateX(-50%)"
    } as const;
  }, [anchor]);

  if (!message) {
    return null;
  }

  return (
    <p
      className="fixed z-[90] w-[min(92vw,640px)] rounded-xl border border-danger/45 bg-danger-soft px-4 py-3 text-sm text-danger shadow-panel"
      role="alert"
      style={style}
    >
      {message}
    </p>
  );
}
