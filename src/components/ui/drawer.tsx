import * as React from "react";
import { Drawer as BaseDrawer } from "@base-ui/react/drawer";
import { cn } from "@/lib/cn";

export const Drawer = BaseDrawer.Root;
export const DrawerTrigger = BaseDrawer.Trigger;
export const DrawerClose = BaseDrawer.Close;
export function DrawerTitle({ className, ...props }: React.ComponentProps<typeof BaseDrawer.Title>) {
  return <BaseDrawer.Title data-slot="drawer-title" className={cn("break-words text-base font-semibold leading-snug text-pretty", className)} {...props}/>;
}
export function DrawerDescription({ className, ...props }: React.ComponentProps<typeof BaseDrawer.Description>) {
  return <BaseDrawer.Description data-slot="drawer-description" className={cn("mt-0.5 break-words text-left text-xs leading-relaxed text-muted", className)} {...props}/>;
}
export function DrawerContent({ className, children, ...props }: React.ComponentProps<typeof BaseDrawer.Popup>) {
  return <BaseDrawer.Portal>
    <BaseDrawer.Backdrop className="fixed inset-0 z-50 bg-ink/55"/>
    <BaseDrawer.Viewport className="fixed inset-0 z-50 flex min-w-0 items-end justify-center overflow-x-hidden">
      <BaseDrawer.Popup data-slot="drawer-content" className={cn("relative flex max-h-[90dvh] w-full min-w-0 max-w-full flex-col overflow-x-clip rounded-t-2xl border border-line bg-card text-ink shadow-lg outline-none", className)} {...props}>
        <div className="mx-auto my-2 h-1.5 w-12 shrink-0 rounded-full bg-field/40" aria-hidden="true"/>
        <BaseDrawer.Content className="flex min-h-0 min-w-0 w-full flex-1 flex-col overflow-x-clip">{children}</BaseDrawer.Content>
      </BaseDrawer.Popup>
    </BaseDrawer.Viewport>
  </BaseDrawer.Portal>;
}
export function DrawerHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="drawer-header" className={cn("flex shrink-0 flex-col gap-1 border-b border-line px-3 pb-2.5 pt-1 sm:px-3.5", className)} {...props}/>;
}
export function DrawerFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="drawer-footer" className={cn("sticky bottom-0 z-10 grid shrink-0 grid-cols-2 items-center gap-2 border-t border-line bg-card px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 sm:px-3.5 [&>*]:min-w-0 [&_a]:w-full [&_a]:justify-center [&_button]:min-h-[44px] [&_button]:w-full [&_button]:justify-center lg:[&_button]:min-h-[40px] [&_a]:min-h-[44px] lg:[&_a]:min-h-[40px] max-lg:[&>*[class*='text-danger']:nth-last-child(3)]:col-span-2 max-lg:[&>*[class*='text-danger']:nth-last-child(3)]:order-first max-lg:[&>*[class*='text-danger']:nth-child(3):last-child]:col-span-2 [&>*:only-child]:col-span-2 lg:flex lg:justify-end lg:[&_button]:w-32 lg:[&_button]:max-w-32 lg:[&_a]:w-32 lg:[&_a]:max-w-32 lg:[&>*]:flex-none", className)} {...props}/>;
}
