import * as React from "react";
import { cn } from "@/lib/cn";

/** Native accessible label: Base UI controls support htmlFor/id directly. */
export function Label({ className, ...props }: React.ComponentProps<"label">) {
  return <label data-slot="label" className={cn("block text-[13px] font-medium leading-snug text-ink peer-disabled:cursor-not-allowed peer-disabled:opacity-60", className)} {...props} />;
}
