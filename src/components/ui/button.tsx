import * as React from "react";
import { Button as BaseButton } from "@base-ui/react/button";
import type { VariantProps } from "class-variance-authority";
import { buttonVariants } from "@/lib/button-style";
import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/cn";

/** shadcn Button backed by Base UI. asChild remains available to legacy callers. */
export function Button({
  className, variant, size, asChild = false, type, loading = false, disabled, children, ...props
}: React.ComponentProps<typeof BaseButton> & VariantProps<typeof buttonVariants> & {asChild?: boolean; loading?: boolean}) {
  return <BaseButton data-slot="button" render={asChild && React.isValidElement(children) ? children : undefined}
    type={asChild ? undefined : type ?? "button"} disabled={disabled || loading} aria-busy={loading || undefined}
    className={cn(buttonVariants({variant, size}),className)} {...props}>
    {asChild ? undefined : <>{loading ? <LoaderCircle className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : null}{children}</>}
  </BaseButton>;
}
