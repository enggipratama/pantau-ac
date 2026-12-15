import * as React from "react";
import { Switch as BaseSwitch } from "@base-ui/react/switch";
import { cn } from "@/lib/cn";

export function Switch({ className, ...props }: React.ComponentProps<typeof BaseSwitch.Root>) {
  return <BaseSwitch.Root nativeButton render={<button type="button"/>} data-slot="switch"
    className={cn("peer relative inline-flex h-9 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5 outline-none transition-colors before:absolute before:inset-x-0 before:top-1/2 before:h-6 before:-translate-y-1/2 before:rounded-full before:border before:border-transparent before:bg-field/50 before:shadow-inner before:transition-colors focus-visible:ring-2 focus-visible:ring-steel focus-visible:ring-offset-2 data-[checked]:before:bg-steel disabled:cursor-not-allowed disabled:opacity-50", className)} {...props}>
    <BaseSwitch.Thumb data-slot="switch-thumb" className="pointer-events-none relative block h-5 w-5 rounded-full bg-white shadow-sm transition-transform data-[checked]:translate-x-5"/>
  </BaseSwitch.Root>;
}
