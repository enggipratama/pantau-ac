import * as React from "react";
import { Tabs as BaseTabs } from "@base-ui/react/tabs";
import { cn } from "@/lib/cn";

export const Tabs = BaseTabs.Root;
export function TabsList({ className, ...props }: React.ComponentProps<typeof BaseTabs.List>) {
  return <BaseTabs.List data-slot="tabs-list" className={cn("grid w-full min-w-0 gap-1 rounded-xl border border-line bg-card p-[3px]", className)} {...props}/>;
}
export function TabsTrigger({ className, ...props }: React.ComponentProps<typeof BaseTabs.Tab>) {
  return <BaseTabs.Tab data-slot="tabs-trigger" className={cn("min-h-[44px] min-w-0 whitespace-normal break-words rounded-lg px-3 py-1.5 text-sm font-semibold text-muted transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel data-[active]:bg-soft data-[active]:text-steel data-[active]:ring-1 data-[active]:ring-inset data-[active]:ring-line lg:min-h-[40px]", className)} {...props}/>;
}
export const TabsContent = BaseTabs.Panel;
