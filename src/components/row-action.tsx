import type { ButtonHTMLAttributes } from "react";
import { Eye, PencilLine, Trash2, Check, Download, RotateCcw, Ellipsis } from "lucide-react";
import { cn } from "@/lib/cn";

const actions = {
  view: { Icon: Eye, label: "Lihat", tone: "border border-steel/25 bg-steel/10 text-steel hover:bg-steel/15 active:bg-steel/20" },
  edit: { Icon: PencilLine, label: "Ubah", tone: "border border-amber/35 bg-amber-bg text-amber hover:bg-amber-bg/80 active:bg-amber-bg" },
  delete: { Icon: Trash2, label: "Hapus", tone: "border border-danger/25 bg-danger-bg text-danger hover:bg-danger-bg/80 active:bg-danger-bg" },
  complete: { Icon: Check, label: "Selesaikan", tone: "border border-ok/25 bg-ok-bg text-ok hover:bg-ok-bg/80 active:bg-ok-bg" },
  download: { Icon: Download, label: "Unduh", tone: "border border-steel/25 bg-steel/10 text-steel hover:bg-steel/15" },
  reset: { Icon: RotateCcw, label: "Reset", tone: "border border-line bg-soft text-muted hover:bg-line" },
  more: { Icon: Ellipsis, label: "Aksi lainnya", tone: "border border-line bg-soft text-ink hover:bg-line" },
};
export type RowActionKind = keyof typeof actions;

/** Icon-only action button. Accessible name and title retain the action context. */
export function RowAction({ kind, label, className, type = "button", title, "aria-label": ariaLabel, ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { kind: RowActionKind; label?: string }) {
  const { Icon, label: fallback, tone } = actions[kind];
  const name = ariaLabel ?? label ?? fallback;
  return (
    <button type={type} aria-label={name} title={title ?? name}
      className={cn("inline-flex size-8 shrink-0 items-center justify-center rounded-md transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel disabled:cursor-not-allowed disabled:opacity-50", tone, className)}
      {...props}>
      <Icon className="size-4" aria-hidden="true" />
    </button>
  );
}
