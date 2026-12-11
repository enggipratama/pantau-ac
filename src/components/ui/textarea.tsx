import * as React from "react";
import { cn } from "@/lib/cn";

export function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn("flex min-h-24 w-full min-w-0 resize-y rounded-lg border border-field bg-card px-3 py-2 text-base leading-6 text-ink outline-none placeholder:text-muted focus-visible:border-steel focus-visible:ring-2 focus-visible:ring-steel/20 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm", className)}
      {...props}
    />
  );
}
