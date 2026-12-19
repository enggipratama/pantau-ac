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
  // Desain gabungan P1.1: semua ukuran tombol 44px mobile / 40px desktop,
  // teks 14px; utama terisi teal, sekunder outline lebih tegas, destruktif
  // merah muda (varian dari button-style, dipertegas di sini).
  const sizeClass = size === "icon" || size === "iconSm"
    ? "h-[40px] min-h-[40px] w-[40px] min-w-[40px] px-0 lg:h-[36px] lg:min-h-[36px] lg:w-[36px] lg:min-w-[36px]"
    : "min-h-[40px] px-3 text-[13px] lg:min-h-[36px]";
  const variantClass = variant === "secondary" ? "border-steel/60" : variant === "dangerSoft" ? "border-danger/45" : undefined;
  return <BaseButton data-slot="button" render={asChild && React.isValidElement(children) ? children : undefined}
    type={asChild ? undefined : type ?? "button"} disabled={disabled || loading} aria-busy={loading || undefined}
    className={cn(buttonVariants({variant, size}), sizeClass, variantClass, className)} {...props}>
    {asChild ? undefined : <>{loading ? <LoaderCircle className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : null}{children}</>}
  </BaseButton>;
}
