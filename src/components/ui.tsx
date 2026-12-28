import { DATA_INCOMPLETE_LABEL, DATA_INCOMPLETE_HELP } from "@/lib/part-data-label";
import { STATUS_SHORT_LABEL } from "@/lib/status-label";
import { Children, cloneElement, isValidElement, useId, useState, useEffect, type ReactNode, type ReactElement } from "react";
import type { StatusName } from "@/lib/engine";
import { STATUS_FILL_CLASS, STATUS_ICON } from "@/lib/status-style";
import { type BadgeTone } from "@/lib/button-style";
import { useMediaQuery } from "@/lib/use-media";
import { Badge } from "@/components/ui/badge";
export { RoleBadge, type AppRole } from "@/components/ui/badge";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerClose, DrawerContent, DrawerBody, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Combobox, type ComboOption } from "@/components/combobox";
import { CircleHelp, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { ConfirmDialog } from "@/components/confirm-dialog";


/** Badge tones climb from light to dark with urgency, and each carries an icon, so status never rides on hue alone. */
const STATUS_TONE: Record<StatusName, BadgeTone> = {
  AMAN: "ok",
  "PREPARE PART": "prepare",
  "URGENT PREPARE": "urgent",
  "CEK HM": "hm",
  OVERDUE: "overdue",
};


/**
 * Badge status: label tindakan singkat.
 */
export function StatusBadge({ status, reason }: { status: StatusName | null; reason?: string }) {
  if (!status) return <Badge tone="warning" title={reason || DATA_INCOMPLETE_HELP} aria-label={reason ? `${DATA_INCOMPLETE_LABEL}: ${reason}` : DATA_INCOMPLETE_HELP}><CircleHelp className="h-3 w-3" aria-hidden="true" /><span className="min-w-0 truncate">{DATA_INCOMPLETE_LABEL}</span></Badge>;
  return (
    <Badge tone={STATUS_TONE[status]} title={STATUS_SHORT_LABEL[status]} aria-label={STATUS_SHORT_LABEL[status]}>
      <StatusIcon status={status} className="h-3 w-3" />
      <span className="min-w-0 truncate">{STATUS_SHORT_LABEL[status]}</span>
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
    <span aria-hidden="true" title={STATUS_SHORT_LABEL[status]}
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
        ? <label htmlFor={controlId} className="mb-1 block min-w-0 max-w-full break-words text-[13px] font-medium leading-snug text-ink">{label}</label>
        : <span id={id + "-label"} className="mb-1 block min-w-0 max-w-full break-words text-[13px] font-medium leading-snug text-ink">{label}</span>}
      {content}
      {helper ? <p id={helperId} className="mt-1 text-xs leading-relaxed text-muted">{helper}</p> : null}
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
  dismissible = true,
  dirty = false,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  description?: string;
  size?: "sm" | "md" | "lg";
  dismissible?: boolean;
  dirty?: boolean;
  children: ReactNode;
}) {
  const wide = useMediaQuery("(min-width: 768px)");
  const [discard, setDiscard] = useState(false);
  useEffect(() => { if (!open) setDiscard(false); }, [open]);
  const onOpenChange = (next: boolean) => {
    if (next || !dismissible || discard) return;
    if (dirty) setDiscard(true);
    else onClose();
  };
  const discardDialog = <ConfirmDialog open={open && discard} onOpenChange={setDiscard}
    title="Buang perubahan?" description="Isian belum disimpan." confirmLabel="Buang"
    onConfirm={() => { setDiscard(false); onClose(); }} />;
  const describedBy = description ? {} : { "aria-describedby": undefined };
  if (wide) {
    return (
      <> <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className={`w-[calc(100vw-1rem)] min-w-0 max-h-[90dvh] ${size === "lg" ? "sm:max-w-2xl" : size === "sm" ? "sm:max-w-sm" : "sm:max-w-lg"}`} {...describedBy}>
          <DialogHeader className={`px-2.5 sm:px-3 ${dismissible ? "" : "[&_button[aria-label=Tutup]]:hidden"}`}>
            <DialogTitle className="min-w-0 break-words text-[15px] font-semibold leading-snug text-pretty">{title}</DialogTitle>
            {description ? <DialogDescription className="mt-0.5 min-w-0 break-words text-xs leading-relaxed">{description}</DialogDescription> : null}
          </DialogHeader>
          <DialogBody>{children}</DialogBody>
        </DialogContent>
      </Dialog>{discardDialog}</>
    );
  }
  return (
    <> <Drawer open={open} onOpenChange={onOpenChange} swipeDirection="down">
      <DrawerContent className="max-h-[90dvh]" {...describedBy}>
        <DrawerHeader className={`min-w-0 flex-row items-center justify-between gap-2 px-2.5 sm:px-3`}>
          <div className="min-w-0">
            <DrawerTitle className="min-w-0 break-words text-[15px] font-semibold leading-snug text-pretty">{title}</DrawerTitle>
            {description ? <DrawerDescription className="mt-0.5 min-w-0 break-words text-xs leading-relaxed text-muted">{description}</DrawerDescription> : null}
          </div>
          {dismissible ? <DrawerClose aria-label="Tutup" title="Tutup" className="-mr-1 flex h-10 w-10 md:h-9 md:w-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel"><X className="h-5 w-5" aria-hidden="true" /></DrawerClose> : null}
        </DrawerHeader>
        <DrawerBody>{children}</DrawerBody>
      </DrawerContent>
    </Drawer>{discardDialog}</>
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
 *  still fill their equal cell.
 *  The filters grid must NOT be w-full: in the lg row its flex basis would be
 *  100% of the card, squeezing the flex-1 search (basis 0) to an icon-only
 *  box (regression PR #86, terlihat di HM/Master/Backlog/Semua Site). In the
 *  phone/tablet column it stretches full width without w-full. Beside filters,
 *  search also keeps a 16rem floor from lg so its placeholder stays visible
 *  and the capped filter cells shrink instead. */
export function Toolbar({ search, filters, actions, children, className }: {
  search?: ReactNode; filters?: ReactNode; actions?: ReactNode; children?: ReactNode; className?: string;
}) {
  return (
    <div data-slot="toolbar" className={cn("flex w-full min-w-0 max-w-full flex-col gap-1.5 lg:flex-row lg:flex-wrap lg:items-center [&_button]:!min-h-[2.25rem] md:[&_button]:!min-h-[2rem] [&_input:not([type=checkbox])]:!h-[2.25rem] md:[&_input:not([type=checkbox])]:!h-[2rem] [&_select]:!h-[2.25rem] md:[&_select]:!h-[2rem]", className)}>
      {search ? <div className="w-full min-w-0 lg:min-w-56 lg:flex-1 [&_input:not([type=checkbox])]:w-full">{search}</div> : null}
      {filters || actions ? (
        <div className="flex w-full min-w-0 flex-wrap items-center gap-1.5 lg:w-auto lg:flex-wrap lg:max-w-full [&>*]:min-w-0 [&>*]:flex-1 [&>*]:basis-[calc(50%_-_0.1875rem)] [&>*:only-child]:basis-full [&>*:last-child:nth-child(odd)]:basis-full lg:[&>*:last-child:nth-child(odd)]:basis-auto lg:[&>*]:flex-none lg:[&>*]:basis-auto lg:[&>*:only-child]:basis-auto [&_[data-slot=button]]:w-full lg:[&_[data-slot=button]]:w-auto [&_a[data-slot=button]]:justify-center [&_button]:w-full lg:[&_button]:w-auto [&_button]:justify-center [&_button]:whitespace-nowrap [&_input:not([type=checkbox])]:w-full [&_select]:w-full lg:[&_select]:w-auto">
          {filters}
          {actions}
        </div>
      ) : null}
      {children}
    </div>
  );
}

/** Chip filter wrap penuh, tidak terpotong tepi dan tidak menyisakan kosong kanan. */
export function ChipRow({ children, className, label = "Filter aktif" }: { children: ReactNode; className?: string; label?: string }) {
  return (
    <div data-slot="chip-row" role="group" aria-label={label}
      className={cn("flex min-w-0 flex-wrap items-center gap-1.5 [&>*]:min-h-9 [&>*]:min-w-0 md:[&>*]:min-h-8", className)}>
      {children}
    </div>
  );
}

/** Form/popup footer: satu pola dengan DialogFooter, tombol sejajar satu
 *  baris sama lebar dan sama tinggi kontrol, label utuh membungkus. */
export function FormActions({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div data-slot="form-actions"
      className={cn(
        "grid shrink-0 auto-cols-fr grid-flow-col items-stretch gap-1.5 border-t border-line bg-card [&>*]:min-w-0 [&_a]:h-full [&_a]:min-h-[2rem] [&_a]:w-full [&_a]:justify-center [&_a]:px-2 [&_a]:text-center [&_button]:h-full [&_button]:min-h-[2rem] [&_button]:w-full [&_button]:justify-center [&_button]:px-2 [&_button]:text-center max-md:[&_a]:min-h-[2.25rem] max-md:[&_button]:min-h-[2.25rem] [&_span]:whitespace-normal",
        className,
      )}>
      {children}
    </div>
  );
}

/** Card footer: tombol compact selebar labelnya, grup rata kanan, tinggi
 *  sama dalam baris (44px sentuh di HP, 34px mulai md). */
export function CardActions({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div data-slot="card-actions"
      className={cn(
        "flex flex-wrap items-center justify-start gap-1.5 border-t border-line px-2.5 py-1.5 sm:px-3",
        "[&>*]:min-w-0 [&>*]:shrink-0 [&_a]:min-h-9 [&_a]:w-auto [&_a]:justify-center [&_button]:min-h-9 [&_button]:w-auto [&_button]:justify-center md:[&_a]:min-h-[2rem] md:[&_button]:min-h-[2rem]",
        className,
      )}>
      {children}
    </div>
  );
}

/** Form section card: header (title + description) and body. */
export function SectionCard({ title, titleBadge, description, actions, children, className }: {
  title: ReactNode; titleBadge?: ReactNode; description?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <section data-slot="section-card" className={cn("flex h-auto min-w-0 flex-col rounded-2xl border border-line bg-card", className)}>
      <header className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-b border-line px-2.5 py-1.5 sm:px-3">
        <div className="min-w-0">
          <div data-slot="section-card-heading" className="flex min-w-0 flex-wrap items-center gap-1.5">
            <h2 data-slot="section-card-title" title={typeof title==="string"?title:undefined} className={cn("min-w-0 break-words text-[15px] font-semibold leading-snug text-ink", typeof title==="string"&&"line-clamp-2")}>{title}</h2>
            {titleBadge}
          </div>
          {description ? <p title={typeof description==="string"?description:undefined} className={cn("mt-0.5 break-words text-xs leading-snug text-muted",typeof description==="string"&&"line-clamp-2")}>{description}</p> : null}
        </div>
        {actions ? <div data-slot="section-card-actions" className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2 [&>*]:min-w-0 [&>*]:shrink-0 [&_a]:w-auto [&_a]:justify-center [&_button]:min-h-9 [&_button]:w-auto [&_button]:justify-center md:[&_button]:min-h-[2rem]">{actions}</div> : null}
      </header>
      <div className="flex min-w-0 flex-col px-2.5 py-2 sm:px-3">{children}</div>
    </section>
  );
}

/** Short fields in two columns from sm, one column on phones. */
export function FormGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <div data-slot="form-grid" className={cn("grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 [&>*:only-child]:sm:col-span-2", className)}>{children}</div>;
}

/** Phone list row, two tiers: title + meta left, key number + badge right,
 *  actions (when given) on a full-width equal row underneath. */
export function ListRow({ title, meta, metaDetail, value, valueLabel, badge, actions, className, onOpen, openLabel }: {
  title: ReactNode; meta?: ReactNode; metaDetail?: ReactNode; value?: ReactNode; valueLabel?: ReactNode;
  badge?: ReactNode; actions?: ReactNode; className?: string;
  /** Seluruh card clickable membuka detail; tombol Lihat tidak perlu. Aksi sekunder tetap terpisah. */
  onOpen?: () => void; openLabel?: string;
}) {
  return (
    <article data-slot="list-row" data-preview={onOpen?"true":undefined} className={cn("relative flex h-auto min-w-0 max-w-full flex-col rounded-2xl border border-line bg-card px-2.5 py-2 sm:px-3 sm:py-2", onOpen && "cursor-pointer transition-colors ui-interactive focus-within:border-steel", className)}>
      {onOpen ? <button type="button" aria-label={openLabel ?? "Lihat detail"} onClick={onOpen} className="absolute inset-0 z-0 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel" /> : null}
      <div className={`pointer-events-none relative z-[1] flex [&_a]:pointer-events-auto [&_button]:pointer-events-auto min-w-0 items-start justify-between gap-2 ${actions ? "pb-1.5" : ""}`}>
        <div className="min-w-0 flex-1">
          <div data-slot="list-row-title" className="min-w-0 hyphens-none text-[15px] font-semibold leading-snug text-ink [overflow-wrap:anywhere] [word-break:normal]" title={typeof title === "string" ? title : undefined}>{title}</div>
          {meta ? <div data-slot="list-row-meta" title={typeof meta==="string"?meta:undefined} className="mt-0.5 min-w-0 hyphens-none text-xs leading-relaxed text-muted [overflow-wrap:anywhere] [word-break:normal]">{meta}</div> : null}
          {metaDetail ? <div data-slot="list-row-meta-detail" className="mt-0.5 min-w-0 text-xs text-muted">{metaDetail}</div> : null}
        </div>
        {value != null || badge ? (
          <div className="flex min-w-0 max-w-[45%] shrink flex-col items-end gap-1 text-right">
            {value != null ? (
              <span className="flex max-w-full flex-col items-end">
                {valueLabel ? <span className="hyphens-none text-[11px] font-medium leading-tight text-muted [overflow-wrap:normal] [word-break:normal]">{valueLabel}</span> : null}
                <span className="max-w-full min-w-0 hyphens-none text-lg font-bold leading-tight tabular-nums text-ink [overflow-wrap:anywhere] [word-break:normal]">{value}</span>
              </span>
            ) : null}
            {badge}
          </div>
        ) : null}
      </div>
      
      {actions ? (
        <div data-slot="record-actions" className="relative z-[1] flex flex-wrap items-center justify-start gap-1.5 border-t border-line pt-1.5 [&>*]:min-w-0 [&>*]:shrink-0 [&_a]:min-h-9 [&_a]:w-auto [&_a]:justify-center [&_button]:min-h-9 [&_button]:w-auto [&_button]:justify-center md:[&_a]:min-h-[2rem] md:[&_button]:min-h-[2rem]">
          {actions}
        </div>
      ) : null}
    </article>
  );
}
