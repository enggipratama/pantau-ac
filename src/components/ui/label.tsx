import * as React from "react";
import * as LabelPrimitive from "@radix-ui/react-label";
import { cn } from "@/lib/cn";

export function Label({ className, ...props }: React.ComponentProps<typeof LabelPrimitive.Root>) {
  return <LabelPrimitive.Root data-slot="label" className={cn("block text-sm font-medium leading-snug text-ink peer-disabled:cursor-not-allowed peer-disabled:opacity-60", className)} {...props} />;
}
