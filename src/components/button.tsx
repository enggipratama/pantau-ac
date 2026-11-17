import type { ComponentProps, ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import { Button as UiButton } from "@/components/ui/button";
import type { ButtonVariant } from "@/lib/button-style";
import { cn } from "@/lib/cn";

type Props = Omit<ComponentProps<typeof UiButton>, "variant"> & {
  variant?: ButtonVariant;
  /** Locks the button (no double submit) and shows a spinner with this text. */
  loading?: boolean;
  loadingText?: string;
  full?: boolean;
  fullOnMobile?: boolean;
};

/** App button: shadcn Button plus a loading state. */
export function Button({ variant = "secondary", loading = false, loadingText = "Menyimpan…", full, fullOnMobile, className, disabled, children, ...rest }: Props) {
  return (
    <UiButton
      variant={variant}
      className={cn(full ? "w-full" : fullOnMobile ? "w-full sm:w-auto" : "", className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? (
        <>
          <LoaderCircle className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          {loadingText}
        </>
      ) : (
        children
      )}
    </UiButton>
  );
}

/** Two or more mutually exclusive choices (radio semantics). Same container as every toggle: border-field, bg-soft, rounded-lg. */
export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
  className = "",
}: {
  label: string;
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("grid gap-1 rounded-lg border border-field bg-soft p-1", className)} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            className={`min-h-11 rounded-md px-3 text-base font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-steel md:text-sm ${
              active ? "bg-steel text-white shadow-sm" : "text-ink hover:bg-card active:bg-line"
            }`}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
