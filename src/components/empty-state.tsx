import type { ReactNode } from "react";
import { Button } from "@/components/button";

/** Shared empty card for list/table pages (master, and other empty lists). */
export function EmptyState({
  message,
  action,
  children,
}: {
  message: string;
  action?: { label: string; onClick: () => void };
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-xl border border-line bg-card px-4 py-6">
      <p className="text-sm text-pretty text-muted">{message}</p>
      {action ? (
        <Button variant="primary" onClick={action.onClick}>
          {action.label}
        </Button>
      ) : null}
      {children}
    </div>
  );
}
