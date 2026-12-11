import type { ButtonHTMLAttributes } from "react";
import { Eye, PencilLine, Trash2, Check, Download, RotateCcw, Ellipsis } from "lucide-react";
import { cn } from "@/lib/cn";

const actions = {
  view: { Icon: Eye, label: "Lihat", tone: "bg-steel text-white hover:brightness-110 active:brightness-90" },
  edit: { Icon: PencilLine, label: "Ubah", tone: "bg-amber text-ink hover:brightness-105 active:brightness-90" },
  delete: { Icon: Trash2, label: "Hapus", tone: "bg-danger text-white hover:brightness-110 active:brightness-90" },
  complete: { Icon: Check, label: "Selesaikan", tone: "bg-ok text-white hover:brightness-110 active:brightness-90" },
  download: { Icon: Download, label: "Unduh", tone: "bg-steel text-white hover:bg-steel/90" },
  reset: { Icon: RotateCcw, label: "Reset", tone: "bg-ink text-white hover:brightness-110 active:brightness-90" },
  more: { Icon: Ellipsis, label: "Aksi lainnya", tone: "bg-ink/75 text-white hover:bg-ink" },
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
