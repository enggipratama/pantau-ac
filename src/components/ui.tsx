import { STATUS_LABEL } from "@/lib/status-label";
import { Children, cloneElement, isValidElement, useId, type ReactNode, type ReactElement } from "react";
import type { StatusName } from "@/lib/engine";
import { STATUS_FILL_CLASS, STATUS_ICON } from "@/lib/status-style";
import { type BadgeTone } from "@/lib/button-style";
import { useMediaQuery } from "@/lib/use-media";
import { Badge } from "@/components/ui/badge";
export { RoleBadge, type AppRole } from "@/components/ui/badge";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Combobox, type ComboOption } from "@/components/combobox";
import { CircleHelp, X } from "lucide-react";
import { cn } from "@/lib/cn";


/** Badge tones climb from light to dark with urgency, and each carries an icon, so status never rides on hue alone. */
const STATUS_TONE: Record<StatusName, BadgeTone> = {
  AMAN: "ok",
  "PREPARE PART": "prepare",
  "URGENT PREPARE": "urgent",
  OVERDUE: "overdue",
};


/** Short badge text (RESPONSIVE-BRIEF): full status stays in title/aria-label. */
const STATUS_SHORT: Record<StatusName, string> = {
  AMAN: "Aman",
  "PREPARE PART": "Siapkan",
  "URGENT PREPARE": "Segera",
  OVERDUE: "Lewat",
};

export function StatusBadge({ status }: { status: StatusName | null }) {
  if (!status) return <Badge tone="neutral" title="Belum dihitung" aria-label="Belum dihitung"><CircleHelp aria-hidden="true" /><span className="truncate">Belum</span></Badge>;
  return (
    <Badge tone={STATUS_TONE[status]} title={STATUS_LABEL[status]} aria-label={STATUS_LABEL[status]}>
      <StatusIcon status={status} />
      <span className="truncate">{STATUS_SHORT[status]}</span>
    </Badge>
  );
}

export function StatusIcon({ status, className = "h-3.5 w-3.5" }: { status: StatusName; className?: string }) {
  const Icon = STATUS_ICON[status];
  return <Icon className={`shrink-0 ${className}`} aria-hidden="true" strokeWidth={2.25} />;
}

/** Status indicator: one tile in the status colour with the white icon centred in it
 *  (never a colour square beside a separate icon). */
export function StatusTile({ status, size = "md", className }: { status: StatusName; size?: "sm" | "md"; className?: string }) {
  const Icon = STATUS_ICON[status];
  return (
    <span aria-hidden="true" title={STATUS_LABEL[status]}
      className={cn("inline-flex shrink-0 items-center justify-center rounded-lg text-white", size === "sm" ? "h-6 w-6" : "h-8 w-8", STATUS_FILL_CLASS[status], className)}>
      <Icon className={size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"} strokeWidth={2.5} />
    </span>
  );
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
        ? <label htmlFor={controlId} className="mb-1 block text-[13px] font-medium leading-snug text-ink">{label}</label>
        : <span id={id + "-label"} className="mb-1 block text-[13px] font-medium leading-snug text-ink">{label}</span>}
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
  const wide = useMediaQuery("(min-width: 768px)");
  const onOpenChange = (next: boolean) => {
    if (!next) onClose();
  };
  const describedBy = description ? {} : { "aria-describedby": undefined };
  if (wide) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className={`${size === "lg" ? "sm:max-w-2xl" : "sm:max-w-lg"}${scrollList ? " max-h-[85dvh]" : ""}`} {...describedBy}>
          <DialogHeader className={`px-3 sm:px-3.5 ${scrollList ? "shrink-0" : ""}`}>
            <DialogTitle className="line-clamp-2 text-[15px] font-semibold leading-snug">{title}</DialogTitle>
            {description ? <DialogDescription className="mt-0.5 line-clamp-3 text-xs">{description}</DialogDescription> : null}
          </DialogHeader>
          <DialogBody className={`px-3 py-3 sm:px-3.5 ${scrollList ? "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden" : ""}`}>{children}</DialogBody>
        </DialogContent>
      </Dialog>
    );
  }
  return (
    <Drawer open={open} onOpenChange={onOpenChange} swipeDirection="down">
      <DrawerContent className={scrollList ? "max-h-[88dvh]" : "max-h-[90dvh]"} {...describedBy}>
        <DrawerHeader className={`min-w-0 flex-row items-center justify-between gap-3 px-3 sm:px-3.5 ${scrollList ? "shrink-0" : ""}`}>
          <div className="min-w-0">
            <DrawerTitle className="line-clamp-2 text-[15px] font-semibold leading-snug text-pretty">{title}</DrawerTitle>
            {description ? <DrawerDescription className="mt-0.5 line-clamp-3 text-xs text-muted">{description}</DrawerDescription> : null}
          </div>
          <DrawerClose aria-label="Tutup" title="Tutup" className="-mr-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel"><X className="h-4 w-4" aria-hidden="true" /></DrawerClose>
        </DrawerHeader>
        <div className={`min-h-0 min-w-0 w-full flex-1 overflow-x-hidden overscroll-contain px-3 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-3.5 ${scrollList ? "flex flex-col overflow-y-hidden" : "overflow-y-auto"}`}>{children}</div>
      </DrawerContent>
    </Drawer>
  );
}

export type PickOption = ComboOption;

/** Searchable picker: shadcn Combobox (Popover + cmdk). */
export function Picker(props: { label: string; value: string; options: PickOption[]; onChange: (value: string) => void; placeholder?: string }) {
  return <Combobox {...props} />;
}

/**
 * Layout patterns (LAYOUT-BRIEF 15 Des 2026). Pages compose these instead of
 * inventing toolbar/footer arrangements per page.
 */

/** List/table toolbar (simetri 16 Des 2026): search full width on phones, then
 *  filters + actions in equal cells filling the row on phones/tablet. From lg
 *  search flexes and each control is capped at 14rem, group right; no control
 *  sits in a narrow cell with empty space beside it. Direct children only (no wrapper div).
 *  Search is flex-1/min-w-0 (never w-full): when a caller forces one row on
 *  phones (chat search + X), search absorbs the squeeze instead of the action
 *  cell. Icon-only buttons/links keep a fixed square (40px, 36px from md) and
 *  their container never shrinks, so an X never goes gepeng; text controls
 *  still fill their equal cell. */
export function Toolbar({ search, filters, actions, children, className }: {
  search?: ReactNode; filters?: ReactNode; actions?: ReactNode; children?: ReactNode; className?: string;
}) {
  return (
    <div data-slot="toolbar" className={cn("flex min-w-0 flex-col gap-2 lg:flex-row lg:items-stretch", className)}>
      {search ? <div className="min-w-0 flex-1 [&_input]:w-full">{search}</div> : null}
      {filters || actions ? (
        <div className="grid min-w-0 grid-cols-2 items-stretch gap-2 [&>*]:min-w-0 [&>*]:w-full [&>*:only-child]:col-span-2 [&_a]:w-full [&_a]:justify-center [&_button]:min-h-10 [&_button]:w-full [&_button]:justify-center [&_input]:w-full [&_select]:w-full md:[&_button]:min-h-9 lg:ml-auto lg:auto-cols-[minmax(0,14rem)] lg:grid-flow-col lg:grid-cols-none lg:justify-end lg:[&>*:only-child]:col-span-1 [&:has(button>svg:only-child)]:shrink-0 [&:has(a>svg:only-child)]:shrink-0 [&_button:has(>svg:only-child)]:aspect-square [&_button:has(>svg:only-child)]:w-10 [&_button:has(>svg:only-child)]:shrink-0 [&_button:has(>svg:only-child)]:justify-self-end [&_button:has(>svg:only-child)]:px-0 md:[&_button:has(>svg:only-child)]:w-9 [&_a:has(>svg:only-child)]:aspect-square [&_a:has(>svg:only-child)]:w-10 [&_a:has(>svg:only-child)]:shrink-0 [&_a:has(>svg:only-child)]:justify-self-end [&_a:has(>svg:only-child)]:px-0 md:[&_a:has(>svg:only-child)]:w-9 [&_button:has(>svg:only-child)>svg]:shrink-0 [&_a:has(>svg:only-child)>svg]:shrink-0">
          {filters}
          {actions ? <div className="contents">{actions}</div> : null}
        </div>
      ) : null}
      {children}
    </div>
  );
}

/** Active filter chips: one horizontal scroll row, never wrapping into many rows. */
export function ChipRow({ children, className, label = "Filter aktif" }: { children: ReactNode; className?: string; label?: string }) {
  return (
    <div data-slot="chip-row" role="group" aria-label={label}
      className={cn("-mx-1 flex min-w-0 flex-nowrap items-center gap-1.5 overflow-x-auto px-1 pb-1 [&>*]:shrink-0", className)}>
      {children}
    </div>
  );
}

/** Form footer: Batal left, Simpan right. HP/tablet equal cells filling the
 *  row (single full), sticky above bottom nav; lg buttons capped 8rem, group
 *  right, a single button centred so no empty left side (audit 16 Des). */
export function FormActions({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div data-slot="form-actions"
      className={cn(
        "sticky bottom-[calc(3.75rem+env(safe-area-inset-bottom))] z-10 -mx-3 mt-4 grid grid-cols-2 items-center gap-2 border-t border-line bg-card px-3 py-3",
        "[&>*]:min-w-0 [&_a]:w-full [&_a]:justify-center [&_button]:min-h-10 [&_button]:w-full [&_button]:justify-center",
        "[&>*:only-child]:col-span-2 sm:[&_button]:min-h-9",
        "lg:static lg:mx-0 lg:flex lg:justify-end lg:[&:has(>:only-child)]:justify-center lg:border-t-0 lg:bg-transparent lg:px-0 lg:pb-0 lg:[&_button]:w-32 lg:[&_button]:max-w-32 lg:[&_a]:w-32 lg:[&_a]:max-w-32 lg:[&>*]:flex-none",
        className,
      )}>
      {children}
    </div>
  );
}

/** Card footer: HP/tablet tombol sama besar mengisi card, tunggal penuh.
 *  Mulai lg tombol maks 8rem, grup rata kanan, tunggal di tengah (simetris,
 *  tidak ada ruang kosong kiri). Urutan Lihat kiri, Ubah kanan. */
export function CardActions({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div data-slot="card-actions"
      className={cn(
        "mt-auto grid grid-cols-2 items-stretch gap-2 border-t border-line px-3 py-2 sm:px-3.5",
        "[&>*]:min-w-0 [&>*:only-child]:col-span-2 [&_a]:min-h-8 [&_a]:w-full [&_a]:justify-center [&_button]:min-h-8 [&_button]:w-full [&_button]:justify-center",
        "lg:flex lg:justify-end lg:[&:has(>:only-child)]:justify-center lg:[&_button]:w-32 lg:[&_button]:max-w-32 lg:[&_a]:w-32 lg:[&_a]:max-w-32 lg:[&>*]:flex-none",
        className,
      )}>
      {children}
    </div>
  );
}

/** Form section card: header (title + description) and body. */
export function SectionCard({ title, description, actions, children, className }: {
  title: ReactNode; description?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <section data-slot="section-card" className={cn("min-w-0 rounded-2xl border border-line bg-card", className)}>
      <header className="flex min-w-0 flex-wrap items-start justify-between gap-2 border-b border-line px-3 py-2 sm:px-3.5">
        <div className="min-w-0">
          <h2 className="break-words text-[15px] font-semibold leading-snug text-ink">{title}</h2>
          {description ? <p className="mt-0.5 break-words text-xs leading-relaxed text-muted">{description}</p> : null}
        </div>
        {actions ? <div className="grid w-full min-w-0 grid-cols-2 items-stretch gap-2 sm:w-auto sm:min-w-0 sm:flex-1 sm:auto-cols-[minmax(0,12rem)] sm:grid-flow-col sm:grid-cols-none sm:justify-end lg:ml-auto lg:flex-none [&>*]:min-w-0 [&>*:only-child]:col-span-2 [&>*:nth-child(odd):last-child:not(:only-child)]:col-span-2 [&>span]:max-w-full [&>span]:justify-self-end sm:[&>*:only-child]:col-span-1 sm:[&>*:nth-child(odd):last-child:not(:only-child)]:col-span-1 [&_a]:w-full [&_a]:justify-center [&_button]:w-full [&_button]:justify-center">{actions}</div> : null}
      </header>
      <div className="min-w-0 p-3 sm:p-3.5">{children}</div>
    </section>
  );
}

/** Short fields in two columns from sm, one column on phones. */
export function FormGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <div data-slot="form-grid" className={cn("grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2", className)}>{children}</div>;
}

/** Phone list row, two tiers: title + meta left, key number + badge right,
 *  actions (when given) on a full-width equal row underneath. */
export function ListRow({ title, meta, value, valueLabel, badge, actions, className }: {
  title: ReactNode; meta?: ReactNode; value?: ReactNode; valueLabel?: ReactNode;
  badge?: ReactNode; actions?: ReactNode; className?: string;
}) {
  return (
    <article data-slot="list-row" className={cn("flex h-full min-w-0 flex-col rounded-2xl border border-line bg-card px-3 py-2.5 sm:px-3.5 sm:py-3", className)}>
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="break-words text-[15px] font-semibold leading-snug text-ink" title={typeof title === "string" ? title : undefined}>{title}</div>
          {meta ? <div className="mt-0.5 break-words text-xs leading-relaxed text-muted">{meta}</div> : null}
        </div>
        {value != null || badge ? (
          <div className="flex shrink-0 flex-col items-end gap-1 text-right">
            {value != null ? (
              <span className="max-w-full break-words text-lg font-bold leading-none tabular-nums text-ink">{value}
                {valueLabel ? <span className="ml-1 text-[11px] font-medium text-muted">{valueLabel}</span> : null}
              </span>
            ) : null}
            {badge}
          </div>
        ) : null}
      </div>
      {actions ? <div className="h-1.5" /> : null}
      {actions ? (
        <div className="mt-auto grid grid-cols-2 items-stretch gap-2 border-t border-line pt-2 [&>*]:min-w-0 [&>*:only-child]:col-span-2 [&_a]:min-h-8 [&_a]:w-full [&_a]:justify-center [&_button]:min-h-8 [&_button]:w-full [&_button]:justify-center lg:flex lg:justify-end lg:[&:has(>:only-child)]:justify-center lg:[&_button]:w-32 lg:[&_button]:max-w-32 lg:[&_a]:w-32 lg:[&_a]:max-w-32 lg:[&>*]:flex-none">
          {actions}
        </div>
      ) : null}
    </article>
  );
}
