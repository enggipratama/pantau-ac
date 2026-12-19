import * as React from "react";
import { Switch as BaseSwitch } from "@base-ui/react/switch";
import { cn } from "@/lib/cn";

export function Switch({ className, ...props }: React.ComponentProps<typeof BaseSwitch.Root>) {
  return <BaseSwitch.Root nativeButton render={<button type="button"/>} data-slot="switch"
    className={cn("peer relative inline-flex h-[44px] w-[52px] shrink-0 cursor-pointer items-center rounded-full p-[2px] outline-none transition-colors before:absolute before:inset-x-0 before:top-1/2 before:h-[28px] before:-translate-y-1/2 before:rounded-full before:border before:border-transparent before:bg-field/50 before:transition-colors focus-visible:ring-2 focus-visible:ring-steel focus-visible:ring-offset-2 data-[checked]:before:bg-steel disabled:cursor-not-allowed disabled:opacity-50 lg:h-[40px]", className)} {...props}>
    <BaseSwitch.Thumb data-slot="switch-thumb" className="pointer-events-none relative block h-[24px] w-[24px] rounded-full border border-line bg-white transition-transform data-[checked]:translate-x-[24px]"/>
  </BaseSwitch.Root>;
}
