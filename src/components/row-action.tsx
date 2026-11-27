import type { ButtonHTMLAttributes } from "react";
import { Eye, PencilLine, Trash2, Check, Download, RotateCcw, Ellipsis } from "lucide-react";
import { buttonClass } from "@/lib/button-style";
import { cn } from "@/lib/cn";

const actions = {
  view: { Icon: Eye, label: "Lihat", tone: "border-steel/30 bg-steel/10 text-steel hover:bg-steel/20" },
  edit: { Icon: PencilLine, label: "Ubah", tone: "border-amber/35 bg-amber-bg text-amber hover:border-amber" },
  delete: { Icon: Trash2, label: "Hapus", tone: "border-danger/30 bg-danger-bg text-danger hover:border-danger" },
  complete: { Icon: Check, label: "Selesaikan", tone: "border-ok/30 bg-ok-bg text-ok hover:border-ok" },
  download: { Icon: Download, label: "Unduh", tone: "border-steel/30 bg-steel/10 text-steel hover:border-steel" },
  reset: { Icon: RotateCcw, label: "Reset", tone: "border-line bg-soft text-muted hover:border-steel" },
  more: { Icon: Ellipsis, label: "Aksi lainnya", tone: "border-line bg-soft text-muted hover:border-steel" },
};
export type RowActionKind = keyof typeof actions;

/** 28px visual frame; compact non-overlapping touch target on narrow screens. */
export function RowAction({ kind, label, className, type = "button", title, "aria-label": ariaLabel, ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { kind: RowActionKind; label?: string }) {
  const { Icon, label: fallback, tone } = actions[kind];
  const name = ariaLabel ?? label ?? fallback;
  return (
    <button type={type} aria-label={name} title={title ?? name} className={cn("group inline-flex h-10 w-8 shrink-0 items-center justify-center rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel disabled:cursor-not-allowed disabled:opacity-50 lg:size-7", className)} {...props}>
      <span className={cn("pointer-events-none inline-flex size-7 shrink-0 items-center justify-center rounded-md border transition-colors group-active:brightness-90",tone)}>
        <Icon className="size-3.5" aria-hidden="true" />
      </span>
    </button>
  );
}

/** Legacy text links retain their layout until migrated to an accessible icon link. */
export const rowActionClass = buttonClass("secondary", { size: "sm", className: "gap-1.5 px-2.5" });
