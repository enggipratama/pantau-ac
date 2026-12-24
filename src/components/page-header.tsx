import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

/** One page header for every page: title + description left, actions right.
 *  Actions keep their natural compact width (44px touch target on phones,
 *  36px from md), grouped right and wrapping as a group; never stretched
 *  across a column and labels are never truncated (audit 19 Des 2026). */
export function PageHeader({ icon: Icon, eyebrow, title, description, actions, titleClassName, className }: {
  icon?: LucideIcon;
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  titleClassName?: string;
  className?: string;
}) {
  return (
    <header data-slot="page-header" className={cn("flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between", className)}>
      <div className="flex min-w-0 flex-1 items-center gap-3">
        {Icon && !eyebrow && <span className="page-mark"><Icon size={21} aria-hidden="true"/></span>}
        <div className="min-w-0">
        {eyebrow ? (
          <div className="mb-1 flex min-w-0 flex-wrap items-center gap-1.5 text-xs font-semibold text-steel">
            {Icon ? <Icon className="h-4 w-4 shrink-0" aria-hidden="true" /> : null} {eyebrow}
          </div>
        ) : null}
        <h1 className={cn("text-[22px] font-bold leading-[1.15] tracking-[-0.02em] text-balance text-ink sm:text-[26px]", titleClassName)}>{title}</h1>
        {description ? <div className="mt-1 max-w-[68ch] break-words text-[13px] leading-relaxed text-pretty text-muted">{description}</div> : null}
      </div>
      </div>
      {actions ? <div data-slot="page-header-actions" className="flex w-full min-w-0 flex-wrap items-stretch justify-start gap-1.5 sm:w-auto sm:items-center sm:justify-end [&>*]:min-w-0 [&>button]:w-full sm:[&>button]:w-auto [&>a]:w-full sm:[&>a]:w-auto [&_button]:min-h-9 md:[&_button]:min-h-8">{actions}</div> : null}
    </header>
  );
}

/** Read-only chip beside a page title, compact: only as wide as its text
 *  (height matches the 36px action beside it). A long chip stacks full
 *  width on phones (the action after it does too); from sm it sits right
 *  in its capped cell, next to the action. Text wraps, never truncates. */
function textLength(node: ReactNode): number {
  if (typeof node === "string" || typeof node === "number") return String(node).length;
  if (Array.isArray(node)) return node.reduce((sum, child) => sum + textLength(child), 0);
  if (node && typeof node === "object" && "props" in node) return textLength((node as { props?: { children?: ReactNode } }).props?.children);
  return 0;
}

export function HeaderChip({ children, className }: { children: ReactNode; className?: string }) {
  const long = textLength(children) > 28;
  return <span data-slot="header-chip" data-long={long || undefined} className={cn("inline-flex min-h-9 min-w-0 max-w-full flex-1 basis-0 items-center justify-center rounded-md border border-line bg-card px-1.5 py-1 text-[11px] font-semibold text-muted sm:min-h-8 sm:flex-none sm:basis-auto", "", className)}><span className="min-w-0 break-words text-center">{children}</span></span>;
}
