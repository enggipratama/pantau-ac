import type { ButtonHTMLAttributes } from "react";
import { Eye, PencilLine } from "lucide-react";
import { buttonClass } from "@/lib/button-style";
import { cn } from "@/lib/cn";

/**
 * The one row action for every list, card and table (Master, Daftar, HM, Unit, Backlog, Semua site, Pengaturan):
 * small secondary button (36px), icon + short text, identical on phones and desktop.
 * view = "Lihat" (opens detail), edit = "Ubah" (opens the edit form). Pass a descriptive aria-label for context.
 */
export function RowAction({ kind, label, className, type = "button", ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { kind: "view" | "edit"; label?: string }) {
  const Icon = kind === "view" ? Eye : PencilLine;
  return (
    <button type={type} className={buttonClass("secondary", { size: "sm", className: cn("gap-1.5 px-2.5", className) })} {...props}>
      <Icon className="h-4 w-4" aria-hidden="true" />
      <span>{label ?? (kind === "view" ? "Lihat" : "Ubah")}</span>
    </button>
  );
}

/** Same class for a router <Link> that acts as a row action. */
export const rowActionClass = buttonClass("secondary", { size: "sm", className: "gap-1.5 px-2.5" });
