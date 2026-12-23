import * as React from "react";
import { cn } from "@/lib/cn";

type BubbleVariant = "default" | "secondary" | "muted" | "tinted" | "outline" | "ghost" | "destructive";
type BubbleAlign = "start" | "end";

/** shadcn/ui-style Bubble surface, themed for MEKTEK's steel / cream palette.
 * Conversation semantics, name, badges and actions stay in Message. */
export function Bubble({
  variant = "secondary",
  align = "start",
  className,
  ...props
}: React.ComponentProps<"div"> & { variant?: BubbleVariant; align?: BubbleAlign }) {
  return (
    <div
      data-slot="bubble"
      data-variant={variant}
      data-align={align}
      className={cn(
        "relative w-fit min-w-0 max-w-[min(88%,32rem)] pb-0",
        align === "end" ? "ml-auto" : "mr-auto",
        variant === "ghost" && "w-full max-w-full",
        className,
      )}
      {...props}
    />
  );
}

const styles: Record<BubbleVariant, string> = {
  default: "border-steel bg-steel text-steel-ink",
  secondary: "border-line bg-card text-ink",
  muted: "border-line bg-soft text-ink",
  tinted: "border-steel/30 bg-soft text-ink",
  outline: "border-field bg-transparent text-ink",
  ghost: "border-transparent bg-transparent text-ink shadow-none",
  destructive: "border-danger bg-danger-bg text-danger",
};

export function BubbleContent({
  variant = "secondary",
  align = "start",
  className,
  ...props
}: React.ComponentProps<"div"> & { variant?: BubbleVariant; align?: BubbleAlign }) {
  return (
    <div
      data-slot="bubble-content"
      className={cn(
        "min-w-0 rounded-2xl border px-2.5 py-1.5 text-[13px] leading-relaxed sm:text-sm [overflow-wrap:anywhere]",
        align === "end" ? "rounded-br-md" : "rounded-bl-md",
        styles[variant],
        className,
      )}
      {...props}
    />
  );
}

/** Reaction chips may overlap the lower edge without changing the bubble width.
 * Controls inside should be real, labelled buttons. */
export function BubbleReactions({
  side = "bottom",
  align = "end",
  className,
  ...props
}: React.ComponentProps<"div"> & { side?: "top" | "bottom"; align?: BubbleAlign }) {
  return (
    <div
      data-slot="bubble-reactions"
      className={cn(
        "relative z-10 flex w-fit max-w-full flex-wrap items-center gap-1",
        side === "bottom" ? "-mt-1.5 mb-1" : "-mb-1.5 mt-1",
        align === "end" ? "ml-auto mr-2" : "ml-2 mr-auto",
        className,
      )}
      {...props}
    />
  );
}

export function BubbleGroup({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="bubble-group" className={cn("flex min-w-0 flex-col gap-1.5", className)} {...props} />;
}
