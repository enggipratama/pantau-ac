import * as React from "react";
import { cn } from "@/lib/cn";

export function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn("flex min-h-[88px] w-full min-w-0 resize-y rounded-lg border border-field bg-card px-3 py-2.5 text-base leading-6 text-ink placeholder:text-muted focus:border-steel focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel disabled:cursor-not-allowed disabled:opacity-50 lg:text-sm lg:leading-5", className)}
      {...props}
    />
  );
}
