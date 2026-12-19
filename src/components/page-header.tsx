import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

/** One page header for every page: title + description left, actions right.
 *  Phones: buttons in equal cells filling the row, single button full width;
 *  a chip stays its natural (compact) width and the button beside it fills
 *  the rest. From sm each action cell is capped at 11rem, grouped right;
 *  chips/badges shrink to their text inside the cell, never a wide empty box. */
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
      <div className="min-w-0 flex-1">
        {eyebrow ? (
          <div className="mb-0.5 flex min-w-0 flex-wrap items-center gap-1.5 text-xs font-semibold text-steel">
            {Icon ? <Icon className="h-4 w-4 shrink-0" aria-hidden="true" /> : null} {eyebrow}
          </div>
        ) : null}
        <h1 className={cn("text-[22px] font-bold leading-tight tracking-tight text-ink sm:text-2xl", titleClassName)}>{title}</h1>
        {description ? <div className="mt-0.5 max-w-2xl break-words text-left text-[13px] leading-snug text-muted">{description}</div> : null}
      </div>
      {actions ? <div data-slot="page-header-actions" className="grid w-full min-w-0 grid-cols-2 justify-items-stretch [&>[data-slot=header-chip]]:justify-self-end items-stretch gap-2 [&>*]:min-w-0 [&>*:only-child]:col-span-2 [&>*:only-child]:justify-self-end sm:[&>*:only-child]:justify-self-end [&>*:nth-child(odd):last-child:not(:only-child)]:col-span-2 [&>[data-slot=header-chip][data-long=true]+*]:col-span-2 [&>span]:max-w-full [&>span]:justify-self-end [&>[data-slot=header-chip]]:justify-self-end [&_a]:h-[40px] [&_a]:min-h-[40px] [&_a]:w-auto [&_a]:min-w-32 [&_a]:justify-center [&_button]:h-[40px] [&_button]:min-h-[40px] [&_button]:w-auto [&_button]:min-w-32 [&_button]:justify-center lg:[&_a]:h-[40px] lg:[&_a]:min-h-[40px] lg:[&_button]:h-[40px] lg:[&_button]:min-h-[40px] [&:has(>[data-slot=header-chip])]:grid-cols-[auto_minmax(0,1fr)] sm:w-auto sm:min-w-0 sm:auto-cols-[minmax(0,11rem)] sm:[&>[data-slot=header-chip]]:w-auto sm:grid-flow-col sm:grid-cols-none sm:justify-end sm:[&>*:only-child]:col-span-1 sm:[&>*:nth-child(odd):last-child:not(:only-child)]:col-span-1 sm:[&>[data-slot=header-chip][data-long=true]+*]:col-span-1 lg:flex-none">{actions}</div> : null}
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
  return <span data-slot="header-chip" data-long={long || undefined} className={cn("inline-flex min-h-[40px] w-fit max-w-full items-center justify-center justify-self-start rounded-lg border border-line bg-card px-3 py-1.5 text-left text-xs font-medium text-muted sm:justify-self-end lg:min-h-[40px]", long ? "w-full justify-self-stretch col-span-2 sm:w-fit sm:col-span-1 sm:justify-self-end" : "", className)}><span className="min-w-0 break-words text-left">{children}</span></span>;
}
