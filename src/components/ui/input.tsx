import * as React from "react";
import { fieldClass } from "@/lib/button-style";
import { cn } from "@/lib/cn";

/** shadcn/ui Input: same height, radius, border and font as every other control. */
export function Input({ className, type = "text", ...props }: React.ComponentProps<"input">) {
  return <input data-slot="input" type={type} className={cn(fieldClass, className)} {...props} />;
}
