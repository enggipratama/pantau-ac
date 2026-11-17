import * as React from "react";
import * as SheetPrimitive from "@radix-ui/react-dialog";
import { cn } from "@/lib/cn";

/** shadcn/ui Sheet (Radix Dialog). side="bottom" is the phone pattern: max 90dvh, safe-area padding in the body. */
export const Sheet = SheetPrimitive.Root;
export const SheetTrigger = SheetPrimitive.Trigger;
export const SheetClose = SheetPrimitive.Close;
export const SheetTitle = SheetPrimitive.Title;
export const SheetDescription = SheetPrimitive.Description;

const SIDE = {
  bottom: "inset-x-0 bottom-0 max-h-[90dvh] rounded-t-2xl border-t",
  right: "inset-y-0 right-0 h-full w-[min(24rem,100%)] border-l",
} as const;

export function SheetContent({ className, side = "bottom", children, ...props }: React.ComponentProps<typeof SheetPrimitive.Content> & { side?: keyof typeof SIDE }) {
  return (
    <SheetPrimitive.Portal>
      <SheetPrimitive.Overlay className="fixed inset-0 z-50 bg-ink/50" />
      <SheetPrimitive.Content
        data-slot="sheet-content"
        className={cn("fixed z-50 flex flex-col overflow-hidden border-line bg-card text-ink shadow-xl", SIDE[side], className)}
        {...props}
      >
        {children}
      </SheetPrimitive.Content>
    </SheetPrimitive.Portal>
  );
}
