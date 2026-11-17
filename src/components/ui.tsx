import { useId, useState, type ReactNode } from "react";
import type { StatusName } from "@/lib/engine";
import { STATUS_ICON } from "@/lib/status-style";
import { DialogPanel, DialogRoot } from "@/components/ui/dialog";
import { PopoverPanel, PopoverRoot, PopoverTrigger } from "@/components/ui/popover";

export const fieldClass =
  "min-h-11 w-full rounded-md border border-field bg-card px-3 text-sm text-ink focus:border-steel focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel";

export const btnPrimary =
  "inline-flex min-h-11 items-center justify-center rounded-md border border-steel bg-steel px-4 text-sm font-medium text-steel-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel disabled:opacity-60";
export const btnSecondary =
  "inline-flex min-h-11 items-center justify-center rounded-md border border-ink/15 bg-card px-4 text-sm font-medium text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel disabled:opacity-60";
export const btnDanger =
  "inline-flex min-h-11 items-center justify-center rounded-md border border-danger bg-danger-bg px-4 text-sm font-medium text-danger focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel disabled:opacity-60";

/** Badge tones climb from light to dark with urgency, and each carries an icon, so status never rides on hue alone. */
const STATUS_CLASS: Record<StatusName, string> = {
  AMAN: "bg-ok-bg text-ok",
  "PREPARE PART": "bg-s-prepare-bg text-s-prepare-ink",
  "URGENT PREPARE": "bg-s-urgent text-white",
  OVERDUE: "bg-s-overdue text-white",
};


export const STATUS_LABEL: Record<StatusName, string> = {
  AMAN: "Aman",
  "PREPARE PART": "Siapkan part",
  "URGENT PREPARE": "Segera siapkan",
  OVERDUE: "Lewat jadwal",
};

export function StatusBadge({ status }: { status: StatusName | null }) {
  if (!status) return <span className="inline-flex shrink-0 items-center rounded-md bg-soft px-2 py-1 text-xs font-medium text-muted">Belum dihitung</span>;
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium ${STATUS_CLASS[status]}`}>
      <StatusIcon status={status} />
      {STATUS_LABEL[status]}
    </span>
  );
}

export function StatusIcon({ status, className = "h-3.5 w-3.5" }: { status: StatusName; className?: string }) {
  const Icon = STATUS_ICON[status];
  return <Icon className={`shrink-0 ${className}`} aria-hidden="true" strokeWidth={2.25} />;
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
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
  return (
    <DialogRoot open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <DialogPanel title={title} description={description} size={size}>{children}</DialogPanel>
    </DialogRoot>
  );
}

export type PickOption = { value: string; label: string; hint?: string };

export function Picker({
  label,
  value,
  options,
  onChange,
  placeholder = "Cari",
}: {
  label: string;
  value: string;
  options: PickOption[];
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const listId = useId();
  const selected = options.find((option) => option.value === value);
  const shown = options
    .filter((option) => `${option.label} ${option.hint ?? ""}`.toLowerCase().includes(query.trim().toLowerCase()))
    .slice(0, 40);

  return (
    <PopoverRoot
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <div>
        <span className="mb-1.5 block text-sm text-muted">{label}</span>
        <PopoverTrigger className={`${fieldClass} flex items-center justify-between text-left`} aria-controls={listId}>
          <span className={selected ? "font-mono text-sm" : "text-muted"}>{selected ? selected.label : placeholder}</span>
        </PopoverTrigger>
      </div>
      <PopoverPanel>
        <div className="border-b border-line p-2">
          <input
            autoFocus
            className={fieldClass}
            value={query}
            placeholder={placeholder}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <ul id={listId} className="max-h-64 overflow-y-auto p-1">
          {shown.length === 0 && <li className="px-3 py-3 text-sm text-muted">Tidak ada yang cocok.</li>}
          {shown.map((option) => (
            <li key={option.value}>
              <button
                type="button"
                className="flex min-h-11 w-full items-baseline justify-between gap-3 rounded-md px-2 text-left hover:bg-soft"
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                  setQuery("");
                }}
              >
                <span className="font-mono text-sm">{option.label}</span>
                {option.hint && <span className="truncate text-xs text-muted">{option.hint}</span>}
              </button>
            </li>
          ))}
        </ul>
      </PopoverPanel>
    </PopoverRoot>
  );
}
