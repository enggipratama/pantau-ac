import * as React from "react";
import { RadioGroup as BaseRadioGroup } from "@base-ui/react/radio-group";
import { Radio } from "@base-ui/react/radio";
import { Circle } from "lucide-react";
import { cn } from "@/lib/cn";

export function RadioGroup({ className, ...props }: React.ComponentProps<typeof BaseRadioGroup>) {
  return <BaseRadioGroup data-slot="radio-group" className={cn("grid min-w-0 gap-2", className)} {...props} />;
}
export function RadioGroupItem({ className, ...props }: React.ComponentProps<typeof Radio.Root>) {
  return <Radio.Root data-slot="radio-group-item" nativeButton render={<button type="button"/>} className={cn("relative aspect-square h-[44px] w-[44px] shrink-0 lg:h-[40px] lg:w-[40px] rounded-full text-steel outline-none before:absolute before:inset-2 before:rounded-full before:border before:border-field before:bg-card focus-visible:ring-2 focus-visible:ring-steel focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 data-[checked]:before:border-steel", className)} {...props}>
    <Radio.Indicator className="relative flex items-center justify-center"><Circle className="h-2.5 w-2.5 fill-current"/></Radio.Indicator>
  </Radio.Root>;
}
export function RadioGroupSegment({ className, ...props }: React.ComponentProps<typeof Radio.Root>) {
  return <Radio.Root data-slot="radio-group-segment" nativeButton render={<button type="button"/>} className={cn(
    "flex min-h-[44px] min-w-0 items-center justify-center overflow-hidden rounded-lg px-2.5 py-1.5 text-center text-sm font-medium leading-tight break-words text-ink lg:min-h-[40px] transition-colors hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-steel data-[checked]:bg-card data-[checked]:font-semibold data-[checked]:text-steel data-[checked]:ring-1 data-[checked]:ring-inset data-[checked]:ring-line", className,
  )} {...props}/>;
}
