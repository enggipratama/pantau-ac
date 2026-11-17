import * as Popover from "@radix-ui/react-popover";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function PopoverRoot({ open, onOpenChange, children }: { open: boolean; onOpenChange: (open: boolean) => void; children: ReactNode }) {
  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      {children}
    </Popover.Root>
  );
}

export const PopoverTrigger = Popover.Trigger;

export function PopoverPanel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <Popover.Portal>
      <Popover.Content
        sideOffset={4}
        align="start"
        className={cn(
          "z-50 w-[var(--radix-popover-trigger-width)] overflow-hidden rounded-xl border border-line bg-card",
          className,
        )}
      >
        {children}
      </Popover.Content>
    </Popover.Portal>
  );
}
