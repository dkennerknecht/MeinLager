import type { ComponentProps } from "react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export function StatusPill({ className, ...props }: ComponentProps<typeof Badge>) {
  return <Badge className={cn("shadow-sm", className)} {...props} />;
}
