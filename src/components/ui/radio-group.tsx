import * as React from "react";
import { RadioGroup as BaseRadioGroup } from "@base-ui/react/radio-group";
import { Radio } from "@base-ui/react/radio";
import { Circle } from "lucide-react";
import { cn } from "@/lib/cn";

export function RadioGroup({ className, ...props }: React.ComponentProps<typeof BaseRadioGroup>) {
  return <BaseRadioGroup data-slot="radio-group" className={cn("grid min-w-0 gap-2", className)} {...props} />;
}
export function RadioGroupItem({ className, ...props }: React.ComponentProps<typeof Radio.Root>) {
  return <Radio.Root data-slot="radio-group-item" nativeButton render={<button type="button"/>} className={cn("aspect-square h-5 w-5 shrink-0 rounded-full border border-field bg-card text-steel outline-none focus-visible:ring-2 focus-visible:ring-steel disabled:cursor-not-allowed disabled:opacity-50 data-[checked]:border-steel", className)} {...props}>
    <Radio.Indicator className="flex items-center justify-center"><Circle className="h-2.5 w-2.5 fill-current"/></Radio.Indicator>
  </Radio.Root>;
}
export function RadioGroupSegment({ className, ...props }: React.ComponentProps<typeof Radio.Root>) {
  return <Radio.Root data-slot="radio-group-segment" nativeButton render={<button type="button"/>} className={cn(
    "flex min-h-11 min-w-0 items-center justify-center rounded-lg px-2.5 py-2 text-center text-base font-medium leading-tight text-ink transition-colors hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-steel data-[checked]:bg-card data-[checked]:font-semibold data-[checked]:text-steel data-[checked]:shadow-sm md:text-sm", className,
  )} {...props}/>;
}
