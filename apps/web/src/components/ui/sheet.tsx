import { ReactNode } from "react";

import { Card } from "@/components/ui/card";

export function Sheet({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="space-y-4 bg-surface">
      <h3 className="text-base font-semibold">{title}</h3>
      {children}
    </Card>
  );
}
