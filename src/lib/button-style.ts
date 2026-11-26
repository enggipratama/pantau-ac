import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/cn";

/**
 * One button system for the whole app (DESIGN.md, Tombol), shadcn/ui `buttonVariants` shape.
 * primary: the one main action on a screen (Simpan, Masuk, Impor).
 * secondary: everything else that is a button (Batal, Ubah, Unduh Excel).
 * ghost: quiet text actions (Tutup, Lihat semua).
 * danger: only the final Hapus inside a confirm dialog.
 * dangerText: the entry point to a delete (red text, no fill).
 * Controls share one token: 44px tall, rounded-lg, 16px text on phones and 14px from md.
 * Radius scale (DESIGN.md): controls rounded-lg, badges rounded-md, cards/panels rounded-2xl.
 */
export const buttonVariants = cva(
  "inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg px-4 text-base font-semibold leading-tight whitespace-nowrap transition-[background-color,box-shadow,border-color,transform] duration-150 md:text-sm " +
    "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel " +
    "disabled:cursor-not-allowed disabled:opacity-50 aria-busy:cursor-wait [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "border border-steel bg-steel text-white shadow-sm hover:brightness-110 hover:shadow-md active:brightness-90",
        secondary:
          "border border-line bg-card text-steel shadow-sm hover:border-steel/60 hover:bg-soft active:bg-steel/15 " +
          "aria-pressed:border-steel aria-pressed:bg-steel/15 aria-pressed:font-semibold aria-pressed:text-ink",
        ghost: "border border-transparent text-steel hover:bg-soft active:bg-line",
        danger: "border border-danger bg-danger text-white hover:brightness-90 active:brightness-75",
        dangerText: "border border-transparent text-danger hover:bg-danger-bg/60 active:bg-danger-bg",
      },
      size: {
        default: "",
        icon: "min-w-11 px-0",
      },
    },
    defaultVariants: { variant: "secondary", size: "default" },
  },
);

export type ButtonVariant = NonNullable<VariantProps<typeof buttonVariants>["variant"]>;

export function buttonClass(variant: ButtonVariant = "secondary", opts: { full?: boolean; fullOnMobile?: boolean; className?: string } = {}): string {
  const width = opts.full ? "w-full" : opts.fullOnMobile ? "w-full sm:w-auto" : "";
  return cn(buttonVariants({ variant }), width, opts.className);
}

export const btnPrimary = buttonClass("primary");
export const btnSecondary = buttonClass("secondary");
export const btnGhost = buttonClass("ghost");
export const btnDangerText = buttonClass("dangerText");

/**
 * Field token shared by Input, Select, Combobox and the DatePicker trigger: 44px from padding + line-height
 * (never from min-height alone, so text sits centred in every engine), rounded-lg, border-field (>=3:1), sans + tabular-nums.
 */
export const fieldClass =
  "block h-11 w-full min-w-0 rounded-lg border border-field bg-card px-3 py-[9px] font-sans text-base leading-6 tabular-nums text-ink md:text-sm " +
  "placeholder:text-muted focus:border-steel focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel " +
  "disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-danger";

/** Trigger that looks like a field (Select, Combobox, DatePicker): text left, icon right, centred. */
export const fieldTriggerClass = cn(fieldClass, "flex items-center justify-between gap-2 text-left");

/** Badges: one size, rounded-md, icon and text centred. */
export const badgeVariants = cva("inline-flex min-h-[18px] shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[9px] font-semibold leading-tight whitespace-nowrap [&_svg]:h-3 [&_svg]:w-3 [&_svg]:shrink-0", {
  variants: {
    tone: {
      neutral: "bg-soft text-muted",
      ok: "bg-ok-bg text-ok",
      prepare: "bg-s-prepare-bg text-s-prepare-ink",
      urgent: "bg-s-urgent text-white",
      overdue: "bg-s-overdue text-white",
      warning: "bg-amber-bg text-amber",
      danger: "bg-danger-bg text-danger",
      info: "bg-steel/10 text-steel",
    },
  },
  defaultVariants: { tone: "neutral" },
});

export type BadgeTone = NonNullable<VariantProps<typeof badgeVariants>["tone"]>;
