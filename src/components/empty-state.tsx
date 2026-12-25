import type { ReactNode } from "react";
import { Button } from "@/components/button";
import { Inbox, LoaderCircle, type LucideIcon } from "lucide-react";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader } from "@/components/ui/empty";
import { cn } from "@/lib/cn";

/**
 * One consistent, accessible empty state across tables, lists, charts and mobile cards.
 * Default: a dashed card on its own. `compact`: inside a card, list or chart (no border, light fill).
 * `loading`: data is still on its way — never show a false "0" or "belum ada data" meanwhile.
 * Callers distinguish "belum ada data" (teach + one create action) from
 * "tidak cocok filter" (offer reset) through title/message/action.
 */
export function EmptyState({ message, title, icon: Icon = Inbox, action, children, compact = false, loading = false, className }: {
  message: string;
  title?: string;
  icon?: LucideIcon;
  action?: { label: string; onClick: () => void };
  children?: ReactNode;
  compact?: boolean;
  loading?: boolean;
  className?: string;
}) {
  if (loading) {
    return (
      <Empty role="status" aria-busy="true" className={cn(compact ? "flex flex-none flex-col justify-center rounded-xl border-0 bg-soft/50 px-2.5 py-1.5" : "p-2.5 sm:p-3", className)}>
        <EmptyHeader>
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-soft text-steel" aria-hidden="true"><LoaderCircle className="h-5 w-5 animate-spin" /></span>
          <EmptyDescription>{message}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  return (
    <Empty className={cn(compact ? "flex flex-none flex-col justify-center rounded-xl border-0 bg-soft/50 px-2.5 py-1.5" : "p-2.5 sm:p-3", className)}>
      <EmptyHeader>
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-soft text-steel" aria-hidden="true"><Icon className="h-5 w-5" /></span>
        {title ? <p className="text-[15px] font-semibold text-ink">{title}</p> : null}
        <EmptyDescription className="text-ink/70">{message}</EmptyDescription>
      </EmptyHeader>
      {action || children ? (
        <EmptyContent>
          {action ? <Button variant="primary" onClick={action.onClick}>{action.label}</Button> : null}
          {children}
        </EmptyContent>
      ) : null}
    </Empty>
  );
}
