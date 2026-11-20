import * as React from "react";
import * as RadioGroupPrimitive from "@radix-ui/react-radio-group";
import { Circle } from "lucide-react";
import { cn } from "@/lib/cn";

export function RadioGroup({ className, ...props }: React.ComponentProps<typeof RadioGroupPrimitive.Root>) {
  return <RadioGroupPrimitive.Root data-slot="radio-group" className={cn("grid min-w-0 gap-2", className)} {...props} />;
}
export function RadioGroupItem({ className, ...props }: React.ComponentProps<typeof RadioGroupPrimitive.Item>) {
  return (
    <RadioGroupPrimitive.Item data-slot="radio-group-item" className={cn("aspect-square h-5 w-5 shrink-0 rounded-full border border-field bg-card text-steel outline-none focus-visible:ring-2 focus-visible:ring-steel disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-steel", className)} {...props}>
      <RadioGroupPrimitive.Indicator className="flex items-center justify-center"><Circle className="h-2.5 w-2.5 fill-current" /></RadioGroupPrimitive.Indicator>
    </RadioGroupPrimitive.Item>
  );
}

/** Button-like radio for compact segmented selectors, with native arrow-key navigation. */
export function RadioGroupSegment({ className, ...props }: React.ComponentProps<typeof RadioGroupPrimitive.Item>) {
  return <RadioGroupPrimitive.Item data-slot="radio-group-segment" className={cn(
    "flex min-h-11 min-w-0 items-center justify-center rounded-lg px-2.5 py-2 text-center text-base font-medium leading-tight text-ink transition-colors hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-steel data-[state=checked]:bg-steel data-[state=checked]:text-white data-[state=checked]:shadow-sm md:text-sm",
    className,
  )} {...props} />;
}
