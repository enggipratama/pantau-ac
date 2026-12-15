import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

/** One page header for every page: section label (icon + text, Indonesian), h1 24-28/700, description, actions on the right. */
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
    <header data-slot="page-header" className={cn("flex min-w-0 flex-wrap items-end justify-between gap-3", className)}>
      <div className="min-w-0">
        {eyebrow ? (
          <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-steel">
            {Icon ? <Icon className="h-4 w-4 shrink-0" aria-hidden="true" /> : null} {eyebrow}
          </div>
        ) : null}
        <h1 className={cn("text-2xl font-bold leading-tight tracking-tight text-ink sm:text-[28px]", titleClassName)}>{title}</h1>
        {description ? <div className="mt-1 max-w-2xl text-xs leading-relaxed text-muted sm:text-[13px]">{description}</div> : null}
      </div>
      {actions ? <div className="flex min-w-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

/** Small read-only chip beside a page title ("495 unit terdaftar"). */
export function HeaderChip({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("inline-flex min-h-9 items-center rounded-lg border border-line bg-card px-3 text-xs font-medium text-muted", className)}><span>{children}</span></span>;
}
