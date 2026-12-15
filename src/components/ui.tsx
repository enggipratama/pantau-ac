import { STATUS_LABEL } from "@/lib/status-label";
import { Children, cloneElement, isValidElement, useId, type ReactNode, type ReactElement } from "react";
import type { StatusName } from "@/lib/engine";
import { STATUS_ICON } from "@/lib/status-style";
import { buttonClass, type BadgeTone } from "@/lib/button-style";
import { useMediaQuery } from "@/lib/use-media";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Combobox, type ComboOption } from "@/components/combobox";
import { CircleHelp } from "lucide-react";


/** Badge tones climb from light to dark with urgency, and each carries an icon, so status never rides on hue alone. */
const STATUS_TONE: Record<StatusName, BadgeTone> = {
  AMAN: "ok",
  "PREPARE PART": "prepare",
  "URGENT PREPARE": "urgent",
  OVERDUE: "overdue",
};


export function StatusBadge({ status }: { status: StatusName | null }) {
  if (!status) return <Badge tone="neutral"><CircleHelp aria-hidden="true" />Belum dihitung</Badge>;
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

/**
 * Label + control. The first element child is the control: a native
 * input/select/textarea or a component that forwards `id` to one (e.g. Input),
 * so the label is programmatically bound and clicking it focuses the control.
 * Helper text may follow as siblings. Composite widgets with several buttons
 * must pass `group`: they keep role="group" + aria-labelledby and are never
 * wrapped in a <label>. `error` renders under the control and is wired to it
 * with aria-invalid + aria-describedby.
 */
export function Field({ label, children, error, helper, group = false }: { label: string; children: ReactNode; error?: string | null; helper?: string; group?: boolean }) {
  const id = useId();
  const items = Children.toArray(children);
  const controlIndex = group ? -1 : items.findIndex((item) => isValidElement(item));
  const child = controlIndex >= 0
    ? items[controlIndex] as ReactElement<{ id?: string; "aria-describedby"?: string; "aria-invalid"?: boolean | "true" | "false" }>
    : null;
  // A native element that is not labelable (div, button, ...) cannot take the
  // label association; treat it as a composite group instead.
  const labelable = child != null && (typeof child.type !== "string" || ["input", "select", "textarea"].includes(child.type));
  const controlId = child?.props.id ?? id;
  const errorId = `${controlId}-error`;
  const helperId = `${controlId}-helper`;
  const describedBy = [child?.props["aria-describedby"], helper ? helperId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;
  const content = labelable && child
    ? items.map((item, index) => index === controlIndex
      ? cloneElement(child, {
          id: controlId,
          ...(error || helper ? { ...(error ? { "aria-invalid": true } : {}), "aria-describedby": describedBy } : {}),
        })
      : item)
    : children;
  return (
    <div className="block min-w-0" role={labelable ? undefined : "group"} aria-labelledby={labelable ? undefined : id + "-label"}>
      {labelable
        ? <label htmlFor={controlId} className="mb-1.5 block text-sm font-medium text-ink">{label}</label>
        : <span id={id + "-label"} className="mb-1.5 block text-sm font-medium text-ink">{label}</span>}
      {content}
      {helper ? <p id={helperId} className="mt-1.5 text-xs leading-relaxed text-muted">{helper}</p> : null}
      {error ? <p id={errorId} role="alert" className="mt-1.5 text-xs font-medium text-danger">{error}</p> : null}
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
        <DialogContent className={`${size === "lg" ? "sm:max-w-2xl" : "sm:max-w-lg"}${scrollList ? " max-h-[85dvh]" : ""}`} {...describedBy}>
          <DialogHeader className={`px-3 sm:px-4 ${scrollList ? "shrink-0" : ""}`}>
            <DialogTitle className="text-base font-semibold">{title}</DialogTitle>
            {description ? <DialogDescription className="mt-0.5 text-xs">{description}</DialogDescription> : null}
          </DialogHeader>
          <DialogBody className={`px-3 py-3 sm:px-4 ${scrollList ? "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden" : ""}`}>{children}</DialogBody>
        </DialogContent>
      </Dialog>
    );
  }
  return (
    <Drawer open={open} onOpenChange={onOpenChange} swipeDirection="down">
      <DrawerContent className={scrollList ? "max-h-[88dvh]" : "max-h-[90dvh]"} {...describedBy}>
        <DrawerHeader className={`min-w-0 flex-row items-center justify-between gap-3 px-3 sm:px-4 ${scrollList ? "shrink-0" : ""}`}>
          <div className="min-w-0">
            <DrawerTitle className="text-base font-semibold text-pretty">{title}</DrawerTitle>
            {description ? <DrawerDescription className="mt-0.5 text-xs text-muted">{description}</DrawerDescription> : null}
          </div>
          <DrawerClose className={buttonClass("ghost", { className: "shrink-0" })}>Tutup</DrawerClose>
        </DrawerHeader>
        <div className={`min-h-0 min-w-0 w-full flex-1 overflow-x-hidden overscroll-contain px-3 py-3 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:px-4 ${scrollList ? "flex flex-col overflow-y-hidden" : "overflow-y-auto"}`}>{children}</div>
      </DrawerContent>
    </Drawer>
  );
}

export type PickOption = ComboOption;

/** Searchable picker: shadcn Combobox (Popover + cmdk). */
export function Picker(props: { label: string; value: string; options: PickOption[]; onChange: (value: string) => void; placeholder?: string }) {
  return <Combobox {...props} />;
}
