import { ReactNode } from "react";

import { Card } from "@/components/ui/card";

export function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return (
    <Card className="space-y-3 border-dashed text-center">
      <h3 className="text-lg font-semibold text-ink">{title}</h3>
      <p className="text-sm leading-6 text-ink/66">{description}</p>
      {action}
    </Card>
  );
}
