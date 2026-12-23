import * as React from "react";
import { cn } from "@/lib/cn";
import { Label } from "@/components/ui/label";

export function FieldSet({ className, ...props }: React.ComponentProps<"fieldset">) {
  return <fieldset data-slot="fieldset" className={cn("min-w-0 space-y-3", className)} {...props} />;
}
export function FieldLegend({ className, ...props }: React.ComponentProps<"legend">) {
  return <legend data-slot="field-legend" className={cn("mb-1.5 text-[13px] font-semibold text-ink", className)} {...props} />;
}
export function FieldGroup({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="field-group" className={cn("grid min-w-0 gap-3", className)} {...props} />;
}
export function Field({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="field" className={cn("min-w-0 space-y-1.5", className)} {...props} />;
}
export function FieldLabel({ className, ...props }: React.ComponentProps<typeof Label>) {
  return <Label data-slot="field-label" className={cn("block min-w-0 max-w-full break-words text-[13px] font-medium leading-snug text-ink", className)} {...props} />;
}
export function FieldDescription({ className, ...props }: React.ComponentProps<"p">) {
  return <p data-slot="field-description" className={cn("text-xs leading-relaxed text-muted", className)} {...props} />;
}
export function FieldError({ className, children, ...props }: React.ComponentProps<"p">) {
  if (!children) return null;
  return <p data-slot="field-error" role="alert" className={cn("text-xs font-medium leading-relaxed text-danger", className)} {...props}>{children}</p>;
}
