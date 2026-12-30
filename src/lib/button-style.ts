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
 * Controls share one token, the Unduh Excel button on Kebutuhan Part (Enggi, 20 Des 2026):
 * min-height 2.25rem on phones, 2rem from md, px-3, rounded-lg, 13px semibold text.
 * Every size (default/sm/icon) is that same height; no button is bigger than another. Width follows the label:
 * never full-column by default and the label is never truncated (audit 19 Des 2026).
 * Never override the text size per button: every button in a group must read the same.
 * Radius scale (DESIGN.md): badges rounded-md, controls rounded-lg, small panels rounded-xl, cards/dialogs rounded-2xl. Flat: no decorative shadow (overlay only).
 */
export const buttonVariants = cva(
  "inline-flex w-auto min-w-0 max-w-full shrink-0 items-center justify-center gap-1.5 whitespace-normal rounded-lg px-3 py-1 text-center text-[13px] font-semibold leading-tight transition-[background-color,border-color] duration-150 sm:text-sm " +
    "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel " +
    "disabled:cursor-not-allowed disabled:opacity-50 aria-busy:cursor-wait [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "border border-steel bg-steel text-white hover:brightness-110 active:brightness-90",
        secondary:
          "border border-steel/45 bg-card text-steel ui-interactive active:bg-steel/15 " +
          "aria-pressed:border-steel aria-pressed:bg-soft aria-pressed:font-semibold aria-pressed:text-steel",
        ghost: "border border-transparent text-steel ui-interactive active:bg-line",
        danger: "border border-danger bg-danger text-white hover:brightness-90 active:brightness-75",
        dangerText: "border border-transparent text-danger hover:bg-danger-bg/60 active:bg-danger-bg",
        /** Delete entry point inside a form or dialog footer: soft red button with a frame. */
        dangerSoft: "border border-danger/30 bg-danger-bg/60 text-danger hover:border-danger/60 hover:bg-danger-bg active:brightness-95",
      },
      size: {
        default: "min-h-[var(--control-h)] px-3",
        sm: "min-h-[var(--control-h)] px-3",
        icon: "min-h-[var(--control-h)] min-w-[var(--control-h)] px-0",
        iconSm: "min-h-[var(--control-h)] min-w-[var(--control-h)] px-0",
      },
    },
    defaultVariants: { variant: "secondary", size: "default" },
  },
);

export type ButtonVariant = NonNullable<VariantProps<typeof buttonVariants>["variant"]>;

export type ButtonSize = NonNullable<VariantProps<typeof buttonVariants>["size"]>;

export function buttonClass(variant: ButtonVariant = "secondary", opts: { full?: boolean; fullOnMobile?: boolean; size?: ButtonSize; className?: string } = {}): string {
  const width = opts.full ? "w-full" : opts.fullOnMobile ? "w-full sm:w-auto" : "w-auto";
  return cn(buttonVariants({ variant, size: opts.size }), width, opts.className);
}

export const btnPrimary = buttonClass("primary");
export const btnSecondary = buttonClass("secondary");
export const btnGhost = buttonClass("ghost");
export const btnDangerText = buttonClass("dangerText");

/**
 * Field token shared by Input, Select, Combobox and the DatePicker trigger, mengikuti
 * ukuran tombol toolbar/popup yang lebih kecil (Enggi, 21 Des 2026): height 2.25rem
 * on phones, 2rem from md,
 * (never from min-height alone, so text sits centred in every engine), rounded-lg, border-field (>=3:1), sans + tabular-nums.
 */
export const fieldClass =
  "block h-[var(--control-h)] w-full min-w-0 rounded-lg border border-field bg-card px-2.5 py-1 font-sans text-[13px] font-medium leading-5 tabular-nums text-ink " +
  "placeholder:text-muted focus:border-steel focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel " +
  "disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-danger";

/** Trigger that looks like a field (Select, Combobox, DatePicker): text left, icon right, centred. */
export const fieldTriggerClass = cn(fieldClass, "flex items-center justify-between gap-2 text-left ui-field-trigger");

export const dropdownOptionClass = "relative flex min-h-9 min-w-0 cursor-pointer items-center gap-2 rounded-xl border border-line mb-1.5 last:mb-0 px-2.5 py-1.5 text-[13px] text-ink outline-none ui-option data-[highlighted]:bg-soft data-[selected]:font-semibold data-[disabled]:pointer-events-none data-[disabled]:opacity-50 md:min-h-8";

/** Tautan inline di kartu (kode unit): area sentuh 44px lewat padding,
 *  margin negatif menjaga posisi teks dan tinggi baris tetap. */
export const inlineTouchLinkClass = "relative inline-block px-2 py-3.5 -mx-2 -my-3.5";

/**
 * Badges: SATU ukuran di mana pun (DESIGN.md, Badge seragam): tinggi tetap 20px
 * (bukan h-5, token spacing app lebih kecil), px-1.5, py-0, 11px/600, leading-none,
 * rounded-md, nowrap + truncate, ikon 12px. Ditegakkan juga oleh CSS global
 * [data-slot="badge"] tanpa layer di styles.css, jadi varian lokal kalah.
 */
export const badgeVariants = cva("inline-flex h-[20px] min-h-[20px] max-h-[20px] w-fit max-w-full shrink-0 items-center gap-1 overflow-hidden rounded-md px-1.5 py-0 align-middle text-center text-[11px] font-semibold leading-none whitespace-nowrap [&>*]:min-w-0 [&_svg]:h-3 [&_svg]:w-3 [&_svg]:shrink-0", {
  variants: {
    tone: {
      neutral: "badge-tone-neutral",
      ok: "badge-tone-ok",
      prepare: "badge-tone-prepare",
      urgent: "badge-tone-urgent",
      hm: "badge-tone-hm",
      overdue: "badge-tone-overdue",
      warning: "badge-tone-warning",
      danger: "badge-tone-danger",
      info: "badge-tone-info",
      steel: "badge-tone-steel",
      progress: "badge-tone-progress",
      scheduled: "badge-tone-scheduled",
      history: "badge-tone-history",
      privilege: "badge-tone-privilege",
      unread: "badge-tone-unread",
    },
  },
  defaultVariants: { tone: "neutral" },
});

export type BadgeTone = NonNullable<VariantProps<typeof badgeVariants>["tone"]>;

/** Shared compact action footer and overlay geometry across component families. */
export const actionFooterClass = "grid shrink-0 auto-cols-fr grid-flow-col items-stretch gap-1.5 border-t border-line bg-card [&>*]:min-w-0 [&_a]:h-full [&_a]:min-h-[2rem] [&_a]:w-full [&_a]:justify-center [&_a]:px-2 [&_a]:text-center [&_button]:h-full [&_button]:min-h-[2rem] [&_button]:w-full [&_button]:justify-center [&_button]:px-2 [&_button]:text-center max-md:[&_a]:min-h-[2.25rem] max-md:[&_button]:min-h-[2.25rem] [&_span]:whitespace-normal";
export const overlayPanelClass = "rounded-2xl border border-line bg-card text-ink shadow-lg";
export const choicePopupClass = cn(overlayPanelClass,"flex min-w-0 max-h-[min(24rem,var(--available-height,65dvh))] flex-col overflow-hidden");
export const choiceSearchRowClass = "flex shrink-0 items-center gap-2 border-b border-line bg-card px-2.5";
export const choiceSearchClass = "h-9 min-w-0 flex-1 bg-transparent text-[13px] font-medium outline-none placeholder:text-muted md:h-8";
export const choiceListClass = "min-h-0 flex-1 max-h-72 overflow-y-auto overscroll-contain p-2";

export const recordActionClass = "flex min-w-0 flex-wrap items-center justify-start gap-1.5 border-t border-line [&>*]:min-w-0 [&>*]:shrink-0 [&_a]:min-h-9 [&_a]:w-auto [&_a]:justify-center [&_button]:min-h-9 [&_button]:w-auto [&_button]:justify-center md:[&_a]:min-h-[2rem] md:[&_button]:min-h-[2rem]";
