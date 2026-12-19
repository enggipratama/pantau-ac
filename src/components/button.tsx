import type { ComponentProps, ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import { Button as UiButton } from "@/components/ui/button";
import { RadioGroup, RadioGroupSegment } from "@/components/ui/radio-group";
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
      className={cn("shadow-none hover:shadow-none", full ? "w-full" : fullOnMobile ? "w-full sm:w-auto" : "", className)}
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
    <RadioGroup
      aria-label={label}
      value={value}
      onValueChange={(next) => onChange(next as T)}
      // Di atas HP lebar dibatasi per pilihan (~9rem) supaya tombol tidak
      // meregang mengisi kolom grid; di HP tetap penuh.
      className={cn("grid w-full min-w-0 gap-1 rounded-xl border border-field bg-soft p-[3px] [&>*]:min-w-0", options.length <= 2 ? "sm:max-w-[18rem]" : options.length === 3 ? "sm:max-w-[27rem]" : "sm:max-w-[36rem]", className)}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((option) => (
        <RadioGroupSegment key={option.value} value={option.value}>{option.label}</RadioGroupSegment>
      ))}
    </RadioGroup>
  );
}
