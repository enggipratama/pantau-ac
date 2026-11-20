import * as React from "react";
import { Drawer as DrawerPrimitive } from "vaul";
import { cn } from "@/lib/cn";

export const Drawer = DrawerPrimitive.Root;
export const DrawerTrigger = DrawerPrimitive.Trigger;
export const DrawerClose = DrawerPrimitive.Close;
export const DrawerTitle = DrawerPrimitive.Title;
export const DrawerDescription = DrawerPrimitive.Description;

export function DrawerContent({ className, children, ...props }: React.ComponentProps<typeof DrawerPrimitive.Content>) {
  return <DrawerPrimitive.Portal>
    <DrawerPrimitive.Overlay className="fixed inset-0 z-50 bg-ink/55" />
    <DrawerPrimitive.Content data-slot="drawer-content" className={cn("fixed inset-x-0 bottom-0 z-50 flex max-h-[90dvh] min-w-0 flex-col rounded-t-2xl border border-line bg-card text-ink shadow-xl outline-none", className)} {...props}>
      <div className="mx-auto my-2 h-1.5 w-12 shrink-0 rounded-full bg-field/40" aria-hidden="true" />
      {children}
    </DrawerPrimitive.Content>
  </DrawerPrimitive.Portal>;
}
export function DrawerHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="drawer-header" className={cn("flex flex-col gap-1 border-b border-line px-5 pb-3 pt-1", className)} {...props} />;
}
export function DrawerFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="drawer-footer" className={cn("flex gap-2 px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3", className)} {...props} />;
}
