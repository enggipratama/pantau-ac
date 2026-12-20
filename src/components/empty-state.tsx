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
    <Empty className={cn(compact ? "flex flex-1 flex-col justify-center rounded-xl border-0 bg-soft/60 px-3 py-3" : "px-3 py-3 sm:py-4", className)}>
      <EmptyHeader>
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-soft text-steel" aria-hidden="true"><Icon className="h-5 w-5" /></span>
        {title ? <p className="text-[15px] font-semibold text-ink">{title}</p> : null}
        <EmptyDescription>{message}</EmptyDescription>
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
