import * as React from "react";
import { Drawer as BaseDrawer } from "@base-ui/react/drawer";
import { cn } from "@/lib/cn";

export const Drawer = BaseDrawer.Root;
export const DrawerTrigger = BaseDrawer.Trigger;
export const DrawerClose = BaseDrawer.Close;
export function DrawerTitle({ className, ...props }: React.ComponentProps<typeof BaseDrawer.Title>) {
  return <BaseDrawer.Title data-slot="drawer-title" className={cn("line-clamp-2 text-[15px] font-semibold leading-snug text-pretty", className)} {...props}/>;
}
export function DrawerDescription({ className, ...props }: React.ComponentProps<typeof BaseDrawer.Description>) {
  return <BaseDrawer.Description data-slot="drawer-description" className={cn("mt-0.5 line-clamp-3 text-xs leading-relaxed text-muted", className)} {...props}/>;
}
export function DrawerContent({ className, children, ...props }: React.ComponentProps<typeof BaseDrawer.Popup>) {
  return <BaseDrawer.Portal>
    <BaseDrawer.Backdrop className="fixed inset-0 z-50 bg-ink/55"/>
    <BaseDrawer.Viewport className="fixed inset-0 z-50 flex min-w-0 items-end justify-center overflow-x-hidden">
      <BaseDrawer.Popup data-slot="drawer-content" className={cn("relative flex h-auto max-h-[90dvh] w-full min-w-0 max-w-full flex-col overflow-x-clip rounded-t-2xl border border-line bg-card text-ink shadow-lg outline-none", className)} {...props}>
        <div className="mx-auto my-2 h-1.5 w-12 shrink-0 rounded-full bg-field/40" aria-hidden="true"/>
        <BaseDrawer.Content className="flex min-h-0 min-w-0 w-full flex-1 flex-col overflow-hidden">{children}</BaseDrawer.Content>
      </BaseDrawer.Popup>
    </BaseDrawer.Viewport>
  </BaseDrawer.Portal>;
}
/** A single native vertical scroll surface, shared by every mobile modal. */
export function DrawerBody({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="drawer-body" className={cn("min-h-0 min-w-0 w-full flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-2.5 py-2 sm:px-3", className)} {...props}/>;
}
export function DrawerHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="drawer-header" className={cn("flex shrink-0 flex-col gap-1 border-b border-line px-2.5 py-1.5 sm:px-3", className)} {...props}/>;
}
/** Footer popup sama dengan DialogFooter: sejajar, sama lebar/tinggi. */
export function DrawerFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="drawer-footer" className={cn("grid shrink-0 auto-cols-fr grid-flow-col items-stretch gap-1.5 border-t border-line bg-card pt-2 [&>*]:min-w-0 [&_a]:h-full [&_a]:min-h-[2rem] [&_a]:w-full [&_a]:justify-center [&_a]:px-2 [&_a]:text-center [&_button]:h-full [&_button]:min-h-[2rem] [&_button]:w-full [&_button]:justify-center [&_button]:px-2 [&_button]:text-center max-md:[&_a]:min-h-[2.25rem] max-md:[&_button]:min-h-[2.25rem] [&_span]:whitespace-normal px-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] sm:px-3", className)} {...props}/>;
}
