import type { ButtonHTMLAttributes } from "react";
import { Eye, PencilLine, Trash2, Check, Download, RotateCcw, Ellipsis } from "lucide-react";
import { cn } from "@/lib/cn";
import { buttonClass } from "@/lib/button-style";

const actions = {
  view: { Icon: Eye, label: "Lihat", variant: "secondary" as const },
  edit: { Icon: PencilLine, label: "Ubah", variant: "secondary" as const },
  delete: { Icon: Trash2, label: "Hapus", variant: "dangerSoft" as const },
  complete: { Icon: Check, label: "Selesai", variant: "secondary" as const },
  download: { Icon: Download, label: "Unduh", variant: "secondary" as const },
  reset: { Icon: RotateCcw, label: "Reset", variant: "secondary" as const },
  more: { Icon: Ellipsis, label: "Lainnya", variant: "secondary" as const },
};
export type RowActionKind = keyof typeof actions;

/** Row action: ikon + teks, 44px mobile / 40px desktop (desain gabungan P1.1). */
export function RowAction({ kind, label, className, type = "button", title, "aria-label": ariaLabel, ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { kind: RowActionKind; label?: string }) {
  const { Icon, label: fallback, variant } = actions[kind];
  const text = label ?? fallback;
  const name = ariaLabel ?? text;
  return (
    <button type={type} aria-label={name} title={title ?? name}
      className={cn(buttonClass(variant, { size: "sm", className: "min-h-[44px] lg:min-h-[40px] min-w-[5rem] gap-1.5 px-3 text-[12.5px] shadow-none hover:shadow-none" }), className)} {...props}>
      <Icon className="size-4" aria-hidden="true" />
      <span className="whitespace-nowrap">{text}</span>
    </button>
  );
}
