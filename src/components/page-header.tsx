import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

/** One page header for every page: eyebrow (icon + section), h1, description, actions on the right. */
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
    <header data-slot="page-header" className={cn("flex min-w-0 flex-wrap items-end justify-between gap-2.5", className)}>
      <div className="min-w-0">
        {eyebrow ? (
          <div className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-steel">
            {Icon ? <Icon className="h-3.5 w-3.5" aria-hidden="true" /> : null} {eyebrow}
          </div>
        ) : null}
        <h1 className={cn("text-lg font-bold tracking-tight text-ink sm:text-2xl", titleClassName)}>{title}</h1>
        {description ? <div className="mt-1 max-w-2xl text-xs leading-relaxed text-muted sm:text-sm">{description}</div> : null}
      </div>
      {actions ? <div className="flex min-w-0 flex-wrap items-center gap-1.5">{actions}</div> : null}
    </header>
  );
}

/** Small read-only chip beside a page title ("495 unit terdaftar"). */
export function HeaderChip({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("inline-flex min-h-9 items-center rounded-lg border border-line bg-card px-3 text-xs text-muted", className)}><span>{children}</span></span>;
}
