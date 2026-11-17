import * as React from "react";
import type { VariantProps } from "class-variance-authority";
import { badgeVariants } from "@/lib/button-style";
import { cn } from "@/lib/cn";

export function Badge({ className, tone, ...props }: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ tone }), className)} {...props} />;
}
