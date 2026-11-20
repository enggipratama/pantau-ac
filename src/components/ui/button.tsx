import * as React from "react";
import { Button as BaseButton } from "@base-ui/react/button";
import type { VariantProps } from "class-variance-authority";
import { buttonVariants } from "@/lib/button-style";
import { cn } from "@/lib/cn";

/** shadcn Button backed by Base UI. asChild remains available to legacy callers. */
export function Button({
  className, variant, size, asChild = false, type, children, ...props
}: React.ComponentProps<typeof BaseButton> & VariantProps<typeof buttonVariants> & {asChild?: boolean}) {
  return <BaseButton data-slot="button" render={asChild && React.isValidElement(children) ? children : undefined}
    type={asChild ? undefined : type ?? "button"} className={cn(buttonVariants({variant, size}),className)} {...props}>
    {asChild ? undefined : children}
  </BaseButton>;
}
