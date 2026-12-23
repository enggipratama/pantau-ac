import * as React from "react";
import { cn } from "@/lib/cn";

/** shadcn-style composable Message UI; preserve native semantics and chat actions. */
export function Message({ own = false, className, ...props }: React.ComponentProps<"article"> & { own?: boolean }) {
  return <article data-slot="message" data-own={own} className={cn("flex w-full min-w-0 items-start gap-2 sm:gap-2.5", own ? "ml-auto flex-row-reverse justify-start" : "mr-auto justify-start", className)} {...props} />;
}
export function MessageContent({ own = false, className, ...props }: React.ComponentProps<"div"> & { own?: boolean }) {
  return <div data-slot="message-content" className={cn("max-w-full min-w-0 rounded-2xl border px-2.5 py-1.5 text-[13px] leading-relaxed sm:text-sm [overflow-wrap:anywhere]", own ? "rounded-br-md border-steel bg-steel text-steel-ink" : "rounded-bl-md border-line bg-card text-ink", className)} {...props} />;
}
