import type { ReactNode } from "react";
import { Button } from "@/components/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader } from "@/components/ui/empty";
import { cn } from "@/lib/cn";

/**
 * One consistent, accessible empty state across tables, lists, charts and mobile cards.
 * Default: a dashed card on its own. `compact`: inside a card, list or chart (no border, light fill).
 */
export function EmptyState({ message, action, children, compact = false, className }: {
  message: string;
  action?: { label: string; onClick: () => void };
  children?: ReactNode;
  compact?: boolean;
  className?: string;
}) {
  return (
    <Empty className={cn(compact ? "rounded-xl border-0 bg-soft/60 px-3 py-6 sm:px-4" : "px-3 py-6 sm:px-4 sm:py-8", className)}>
      <EmptyHeader><EmptyDescription className="text-sm leading-relaxed">{message}</EmptyDescription></EmptyHeader>
      {action || children ? (
        <EmptyContent>
          {action ? <Button variant="primary" onClick={action.onClick}>{action.label}</Button> : null}
          {children}
        </EmptyContent>
      ) : null}
    </Empty>
  );
}
