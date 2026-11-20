import type { ReactNode } from "react";
import { Button } from "@/components/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader } from "@/components/ui/empty";

/** One consistent, accessible empty state across tables, lists and mobile cards. */
export function EmptyState({ message, action, children }: {
  message: string;
  action?: { label: string; onClick: () => void };
  children?: ReactNode;
}) {
  return (
    <Empty>
      <EmptyHeader><EmptyDescription>{message}</EmptyDescription></EmptyHeader>
      {action || children ? (
        <EmptyContent>
          {action ? <Button variant="primary" onClick={action.onClick}>{action.label}</Button> : null}
          {children}
        </EmptyContent>
      ) : null}
    </Empty>
  );
}
