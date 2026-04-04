import { ReactNode } from "react";

import { Card } from "@/components/ui/card";

export function StatCard({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <Card className="space-y-2">
      <p className="text-xs uppercase tracking-[0.2em] text-ink/60">{label}</p>
      <p className="text-3xl font-semibold">{value}</p>
      {hint ? <p className="text-xs text-ink/60">{hint}</p> : null}
    </Card>
  );
}
