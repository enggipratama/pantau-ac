import { Children, cloneElement, isValidElement, useId, type ReactNode, type ReactElement } from "react";
import type { StatusName } from "@/lib/engine";
import { STATUS_ICON } from "@/lib/status-style";
import { buttonClass, type BadgeTone } from "@/lib/button-style";
import { useMediaQuery } from "@/lib/use-media";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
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
  const id = useId();
  const items = Children.toArray(children);
  const child = items.length === 1 && isValidElement(items[0]) ? items[0] as ReactElement<{id?:string; "aria-labelledby"?:string}> : null;
  // Only native controls can safely receive an implicit field association.
  // Composite widgets may contain multiple buttons; never wrap them in a label.
  const native = child && typeof child.type === "string" && ["input","select","textarea"].includes(child.type);
  const controlId = child?.props.id ?? id;
  return (
    <div className="block min-w-0" role={native ? undefined : "group"} aria-labelledby={native ? undefined : id+"-label"}>
      {native ? <label htmlFor={controlId} className="mb-1.5 block text-sm text-muted">{label}</label> : <span id={id+"-label"} className="mb-1.5 block text-sm text-muted">{label}</span>}
      {native && child ? cloneElement(child,{id:controlId}) : children}
    </div>
  );
}

export function Modal({
  open,
  title,
  onClose,
  description,
  size,
  scrollList = false,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  description?: string;
  size?: "md" | "lg";
  scrollList?: boolean;
  children: ReactNode;
}) {
  const wide = useMediaQuery("(min-width: 1024px)");
  const onOpenChange = (next: boolean) => {
    if (!next) onClose();
  };
  const describedBy = description ? {} : { "aria-describedby": undefined };
  if (wide) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className={`${size === "lg" ? "sm:max-w-2xl" : "sm:max-w-md"}${scrollList ? " max-h-[80dvh]" : ""}`} {...describedBy}>
          <DialogHeader className={scrollList ? "shrink-0" : undefined}>
            <DialogTitle>{title}</DialogTitle>
            {description ? <DialogDescription>{description}</DialogDescription> : null}
          </DialogHeader>
          <DialogBody className={scrollList ? "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden" : undefined}>{children}</DialogBody>
        </DialogContent>
      </Dialog>
    );
  }
  return (
    <Drawer open={open} onOpenChange={onOpenChange} swipeDirection="down">
      <DrawerContent className={scrollList ? "max-h-[85dvh]" : undefined} {...describedBy}>
        <DrawerHeader className={`min-w-0 flex-row items-center justify-between gap-3 ${scrollList ? "shrink-0" : ""}`}>
          <div className="min-w-0">
            <DrawerTitle className="text-base font-semibold text-pretty">{title}</DrawerTitle>
            {description ? <DrawerDescription className="text-xs text-muted">{description}</DrawerDescription> : null}
          </div>
          <DrawerClose className={buttonClass("ghost", { className: "shrink-0" })}>Tutup</DrawerClose>
        </DrawerHeader>
        <div className={`min-h-0 min-w-0 w-full flex-1 overflow-x-hidden overscroll-contain px-4 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:px-5 ${scrollList ? "flex flex-col overflow-y-hidden" : "overflow-y-auto"}`}>{children}</div>
      </DrawerContent>
    </Drawer>
  );
}

export type PickOption = ComboOption;

/** Searchable picker: shadcn Combobox (Popover + cmdk). */
export function Picker(props: { label: string; value: string; options: PickOption[]; onChange: (value: string) => void; placeholder?: string }) {
  return <Combobox {...props} />;
}
