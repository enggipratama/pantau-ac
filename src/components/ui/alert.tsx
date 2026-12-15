import * as React from "react";
import { cn } from "@/lib/cn";

/** shadcn/ui Alert shell; tone colours come from the app Alert wrapper. */
export function Alert({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="alert" className={cn("flex min-w-0 gap-2 rounded-xl border-l-4 px-3 py-2.5 text-ink sm:px-4 sm:py-3", className)} {...props} />;
}

export function AlertTitle({ className, ...props }: React.ComponentProps<"p">) {
  return <p data-slot="alert-title" className={cn("text-sm font-semibold leading-snug", className)} {...props} />;
}

export function AlertDescription({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="alert-description" className={cn("mt-0.5 text-sm leading-relaxed", className)} {...props} />;
}
