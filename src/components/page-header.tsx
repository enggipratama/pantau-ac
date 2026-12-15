import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

/** One page header for every page: title + description left, action group right with the primary action last.
 *  On phones the actions drop to a full-width row under the title, each action sharing the width equally. */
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
    <header data-slot="page-header" className={cn("flex min-w-0 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between", className)}>
      <div className="min-w-0 flex-1">
        {eyebrow ? (
          <div className="mb-1 flex min-w-0 flex-wrap items-center gap-1.5 text-xs font-semibold text-steel">
            {Icon ? <Icon className="h-4 w-4 shrink-0" aria-hidden="true" /> : null} {eyebrow}
          </div>
        ) : null}
        <h1 className={cn("text-[22px] font-bold leading-tight tracking-tight text-ink sm:text-[26px]", titleClassName)}>{title}</h1>
        {description ? <div className="mt-1 max-w-2xl break-words text-xs leading-relaxed text-muted sm:text-[13px]">{description}</div> : null}
      </div>
      {actions ? <div data-slot="page-header-actions" className="grid w-full min-w-0 grid-cols-2 items-stretch gap-2 [&>*]:min-w-0 [&>[data-slot=header-chip]]:w-auto [&>[data-slot=header-chip]]:justify-self-start [&_a]:w-full [&_a]:justify-center [&_button]:min-h-9 [&_button]:w-full [&_button]:justify-center sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:justify-end sm:[&_a]:w-auto sm:[&_a]:max-w-44 sm:[&_button]:w-auto sm:[&_button]:max-w-44">{actions}</div> : null}
    </header>
  );
}

/** Small read-only chip beside a page title ("495 unit terdaftar"). */
function textLength(node: ReactNode): number {
  if (typeof node === "string" || typeof node === "number") return String(node).length;
  if (Array.isArray(node)) return node.reduce((sum, child) => sum + textLength(child), 0);
  if (node && typeof node === "object" && "props" in node) return textLength((node as { props?: { children?: ReactNode } }).props?.children);
  return 0;
}

export function HeaderChip({ children, className }: { children: ReactNode; className?: string }) {
  const long = textLength(children) > 28;
  return <span data-slot="header-chip" className={cn("inline-flex min-h-8 max-w-full items-center justify-center rounded-lg border border-line bg-card px-2.5 py-1 text-xs font-medium text-muted", long ? "col-span-2 w-full justify-self-stretch sm:col-span-1 sm:w-auto sm:justify-self-start" : "w-auto justify-self-start", className)}><span className="min-w-0 break-words text-center">{children}</span></span>;
}
