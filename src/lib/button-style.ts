import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/cn";

/**
 * One button system for the whole app (DESIGN.md, Tombol), shadcn/ui `buttonVariants` shape.
 * primary: the one main action on a screen (Simpan, Masuk, Impor).
 * secondary: everything else that is a button (Batal, Ubah, Unduh Excel).
 * ghost: quiet text actions (Tutup, Lihat semua).
 * danger: only the final Hapus inside a confirm dialog.
 * dangerText: quiet delete link inside a list row (red text, no fill).
 * dangerSoft: the delete entry point in a form or dialog (Hapus catatan ini): framed soft red.
 * Controls share one token: 36px tall (sm: 32px for row actions), rounded-lg, 13-14px semibold text.
 * Form/modal footers raise buttons back to 40px on phones for touch (FormActions/DialogFooter).
 * Never override the text size per button: every button in a group must read the same.
 * Radius scale (DESIGN.md): badges rounded-md, controls rounded-lg, small panels rounded-xl, cards/dialogs rounded-2xl. Flat: no decorative shadow (overlay only).
 */
export const buttonVariants = cva(
  "inline-flex min-w-0 max-w-full items-center justify-center gap-1.5 overflow-hidden rounded-lg px-2 text-center text-[12.5px] font-semibold leading-tight [overflow-wrap:anywhere] transition-[background-color,border-color] duration-150 sm:text-[13px] " +
    "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel " +
    "disabled:cursor-not-allowed disabled:opacity-50 aria-busy:cursor-wait [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "border border-steel bg-steel text-white hover:brightness-110 active:brightness-90",
        secondary:
          "border border-steel/45 bg-card text-steel hover:border-steel hover:bg-soft active:bg-steel/15 " +
          "aria-pressed:border-steel aria-pressed:bg-soft aria-pressed:font-semibold aria-pressed:text-steel",
        ghost: "border border-transparent text-steel hover:bg-soft active:bg-line",
        danger: "border border-danger bg-danger text-white hover:brightness-90 active:brightness-75",
        dangerText: "border border-transparent text-danger hover:bg-danger-bg/60 active:bg-danger-bg",
        /** Delete entry point inside a form or dialog footer: soft red button with a frame. */
        dangerSoft: "border border-danger/30 bg-danger-bg/60 text-danger hover:border-danger/60 hover:bg-danger-bg active:brightness-95",
      },
      size: {
        default: "min-h-9 px-3",
        sm: "min-h-8 px-2.5 text-[13px] sm:text-[13px]",
        icon: "min-h-9 min-w-9 px-0",
        iconSm: "min-h-8 min-w-8 px-0",
      },
    },
    defaultVariants: { variant: "secondary", size: "default" },
  },
);

export type ButtonVariant = NonNullable<VariantProps<typeof buttonVariants>["variant"]>;

export type ButtonSize = NonNullable<VariantProps<typeof buttonVariants>["size"]>;

export function buttonClass(variant: ButtonVariant = "secondary", opts: { full?: boolean; fullOnMobile?: boolean; size?: ButtonSize; className?: string } = {}): string {
  const width = opts.full ? "w-full" : opts.fullOnMobile ? "w-full sm:w-auto" : "";
  return cn(buttonVariants({ variant, size: opts.size }), width, opts.className);
}

export const btnPrimary = buttonClass("primary");
export const btnSecondary = buttonClass("secondary");
export const btnGhost = buttonClass("ghost");
export const btnDangerText = buttonClass("dangerText");

/**
 * Field token shared by Input, Select, Combobox and the DatePicker trigger: 40px on phones, 36px from md, from padding + line-height
 * (never from min-height alone, so text sits centred in every engine), rounded-lg, border-field (>=3:1), sans + tabular-nums.
 */
export const fieldClass =
  "block h-10 w-full min-w-0 rounded-lg border border-field bg-card px-3 py-[7px] font-sans text-base leading-6 tabular-nums text-ink md:h-9 md:py-[5px] md:text-[13px] md:leading-5 " +
  "placeholder:text-muted focus:border-steel focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel " +
  "disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-danger";

/** Trigger that looks like a field (Select, Combobox, DatePicker): text left, icon right, centred. */
export const fieldTriggerClass = cn(fieldClass, "flex items-center justify-between gap-2 text-left");

/** Badges: one size, rounded-md, icon and text centred. */
export const badgeVariants = cva("inline-flex min-h-5 w-fit max-w-full shrink-0 items-center gap-1 overflow-hidden rounded-md px-1.5 py-0.5 text-[11px] font-semibold leading-tight whitespace-nowrap [&_svg]:h-3.5 [&_svg]:w-3.5 [&_svg]:shrink-0", {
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
      steel: "bg-steel text-white",
    },
  },
  defaultVariants: { tone: "neutral" },
});

export type BadgeTone = NonNullable<VariantProps<typeof badgeVariants>["tone"]>;
