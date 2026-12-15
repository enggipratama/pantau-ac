import type { ReactNode } from "react";
import { Button } from "@/components/button";
import { Inbox, type LucideIcon } from "lucide-react";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader } from "@/components/ui/empty";
import { cn } from "@/lib/cn";

/**
 * One consistent, accessible empty state across tables, lists, charts and mobile cards.
 * Default: a dashed card on its own. `compact`: inside a card, list or chart (no border, light fill).
 */
export function EmptyState({ message, title, icon: Icon = Inbox, action, children, compact = false, className }: {
  message: string;
  title?: string;
  icon?: LucideIcon;
  action?: { label: string; onClick: () => void };
  children?: ReactNode;
  compact?: boolean;
  className?: string;
}) {
  return (
    <Empty className={cn(compact ? "rounded-xl border-0 bg-soft/60 px-3 py-6 sm:px-4" : "px-3 py-6 sm:px-4 sm:py-8", className)}>
      <EmptyHeader>
        <span className="mb-1 flex h-11 w-11 items-center justify-center rounded-xl bg-soft text-steel" aria-hidden="true"><Icon className="h-5 w-5" /></span>
        {title ? <p className="text-[15px] font-semibold text-ink">{title}</p> : null}
        <EmptyDescription className="text-sm leading-relaxed">{message}</EmptyDescription>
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
