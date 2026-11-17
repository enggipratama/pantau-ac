/**
 * One button system for the whole app (DESIGN.md, Tombol).
 * primary: the one main action on a screen (Simpan, Masuk, Impor).
 * secondary: everything else that is a button (Batal, Ubah, Unduh Excel).
 * ghost: quiet text actions (Tutup, Lihat semua).
 * danger: only the final Hapus inside a confirm dialog.
 * dangerText: the entry point to a delete (red text, no fill).
 */
export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "dangerText";

const BASE =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-base font-medium leading-tight transition-colors " +
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel " +
  "disabled:cursor-not-allowed disabled:opacity-50 aria-busy:cursor-wait";

const VARIANT: Record<ButtonVariant, string> = {
  primary: "border border-steel bg-steel text-white hover:bg-[#164450] active:bg-[#0f3540]",
  secondary:
    "border border-steel bg-card text-steel hover:bg-[#e6eff1] active:bg-[#d3e3e7] " +
    "aria-pressed:border-steel aria-pressed:bg-[#d3e3e7] aria-pressed:font-semibold aria-pressed:text-ink",
  ghost: "border border-transparent text-steel hover:bg-soft active:bg-line",
  danger: "border border-danger bg-danger text-white hover:bg-[#8a261d] active:bg-[#6e1e17]",
  dangerText: "border border-transparent text-danger hover:bg-danger-bg/60 active:bg-danger-bg",
};

export function buttonClass(variant: ButtonVariant = "secondary", opts: { full?: boolean; fullOnMobile?: boolean } = {}): string {
  const width = opts.full ? " w-full" : opts.fullOnMobile ? " w-full sm:w-auto" : "";
  return `${BASE} ${VARIANT[variant]}${width}`;
}

export const btnPrimary = buttonClass("primary");
export const btnSecondary = buttonClass("secondary");
export const btnGhost = buttonClass("ghost");
export const btnDangerText = buttonClass("dangerText");
