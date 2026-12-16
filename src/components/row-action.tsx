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
  reset: { Icon: RotateCcw, label: "Atur ulang", variant: "secondary" as const },
  more: { Icon: Ellipsis, label: "Lainnya", variant: "secondary" as const },
};
export type RowActionKind = keyof typeof actions;

/** Row action per DESIGN.md: secondary 32px button, icon + short text, same on phone and desktop. */
export function RowAction({ kind, label, className, type = "button", title, "aria-label": ariaLabel, ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { kind: RowActionKind; label?: string }) {
  const { Icon, label: fallback, variant } = actions[kind];
  const text = label ?? fallback;
  const name = ariaLabel ?? text;
  return (
    <button type={type} aria-label={name} title={title ?? name}
      className={cn(buttonClass(variant, { size: "sm", className: "gap-1 px-2.5 shadow-none hover:shadow-none" }), className)} {...props}>
      <Icon className="size-3.5" aria-hidden="true" />
      <span className="whitespace-nowrap">{text}</span>
    </button>
  );
}
