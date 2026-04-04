import { ReactNode } from "react";

import { Card } from "@/components/ui/card";

export function Dialog({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="space-y-4">
      <h3 className="text-lg font-semibold">{title}</h3>
      {children}
    </Card>
  );
}
