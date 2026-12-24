import * as React from "react";
import { Tabs as BaseTabs } from "@base-ui/react/tabs";
import { cn } from "@/lib/cn";

export const Tabs = BaseTabs.Root;
export function TabsList({ className, ...props }: React.ComponentProps<typeof BaseTabs.List>) {
  return <BaseTabs.List data-slot="tabs-list" className={cn("grid w-full max-w-full min-w-0 gap-1.5 rounded-2xl border border-line bg-card p-1.5", className)} {...props}/>;
}
export function TabsTrigger({ className, ...props }: React.ComponentProps<typeof BaseTabs.Tab>) {
  return <BaseTabs.Tab data-slot="tabs-trigger" className={cn("min-h-9 min-w-0 whitespace-normal break-words rounded-xl px-2.5 py-1 text-[13px] font-semibold md:min-h-8 text-muted transition-colors ui-selectable hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel data-[active]:text-steel", className)} {...props}/>;
}
export const TabsContent = BaseTabs.Panel;
