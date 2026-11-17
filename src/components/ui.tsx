import type { ReactNode } from "react";
import type { StatusName } from "@/lib/engine";
import { STATUS_ICON } from "@/lib/status-style";
import { buttonClass, type BadgeTone } from "@/lib/button-style";
import { useMediaQuery } from "@/lib/use-media";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Combobox, type ComboOption } from "@/components/combobox";


/** Badge tones climb from light to dark with urgency, and each carries an icon, so status never rides on hue alone. */
const STATUS_TONE: Record<StatusName, BadgeTone> = {
  AMAN: "ok",
  "PREPARE PART": "prepare",
  "URGENT PREPARE": "urgent",
  OVERDUE: "overdue",
};


export const STATUS_LABEL: Record<StatusName, string> = {
  AMAN: "Aman",
  "PREPARE PART": "Siapkan part",
  "URGENT PREPARE": "Segera siapkan",
  OVERDUE: "Lewat jadwal",
};

export function StatusBadge({ status }: { status: StatusName | null }) {
  if (!status) return <Badge tone="neutral">Belum dihitung</Badge>;
  return (
    <Badge tone={STATUS_TONE[status]}>
      <StatusIcon status={status} />
      {STATUS_LABEL[status]}
    </Badge>
  );
}

export function StatusIcon({ status, className = "h-3.5 w-3.5" }: { status: StatusName; className?: string }) {
  const Icon = STATUS_ICON[status];
  return <Icon className={`shrink-0 ${className}`} aria-hidden="true" strokeWidth={2.25} />;
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-sm text-muted">{label}</span>
      {children}
    </label>
  );
}

export function Modal({
  open,
  title,
  onClose,
  description,
  size,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  description?: string;
  size?: "md" | "lg";
  children: ReactNode;
}) {
  const wide = useMediaQuery("(min-width: 640px)");
  const onOpenChange = (next: boolean) => {
    if (!next) onClose();
  };
  const describedBy = description ? {} : { "aria-describedby": undefined };
  if (wide) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className={size === "lg" ? "sm:max-w-2xl" : "sm:max-w-md"} {...describedBy}>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description ? <DialogDescription>{description}</DialogDescription> : null}
          </DialogHeader>
          <DialogBody>{children}</DialogBody>
        </DialogContent>
      </Dialog>
    );
  }
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" {...describedBy}>
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
          <div className="min-w-0">
            <SheetTitle className="text-base font-semibold text-pretty">{title}</SheetTitle>
            {description ? <SheetDescription className="text-xs text-muted">{description}</SheetDescription> : null}
          </div>
          <SheetClose className={buttonClass("ghost", { className: "-mr-3" })}>Tutup</SheetClose>
        </div>
        <div className="overflow-y-auto overscroll-contain px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">{children}</div>
      </SheetContent>
    </Sheet>
  );
}

export type PickOption = ComboOption;

/** Searchable picker: shadcn Combobox (Popover + cmdk). */
export function Picker(props: { label: string; value: string; options: PickOption[]; onChange: (value: string) => void; placeholder?: string }) {
  return <Combobox {...props} />;
}
