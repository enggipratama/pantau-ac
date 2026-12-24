import { useId, useMemo, useState, type Ref } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { Combobox as BaseCombobox } from "@base-ui/react/combobox";
import { fieldTriggerClass, btnSecondary, btnPrimary } from "@/lib/button-style";
import { Field, FieldLabel } from "@/components/ui/field";
import { useFloatingBars } from "@/lib/use-floating-bars";
import { cn } from "@/lib/cn";

/** Label section satu baris data; kosong jatuh ke site lalu "Tanpa lokasi" (sama seperti Daftar). */
export function sectionOf(row: { section?: string | null; site?: string | null }): string {
  return (row.section || row.site || "Tanpa lokasi").trim() || "Tanpa lokasi";
}

/**
 * Pilihan section unik terurut HANYA dari baris data site yang dipilih yang diteruskan
 * pemanggil (unit/part site itu). Bukan daftar general: section site lain
 * tidak boleh muncul di filter site ini (Enggi, 21 Des 2026).
 */
export function sectionOptions(rows: Iterable<{ section?: string | null; site?: string | null }>): string[] {
  return [...new Set([...rows].map(sectionOf))].sort((a, b) => a.localeCompare(b, "id"));
}

/** Kosong = semua section. Lebih dari satu = gabungan (PDL + PPS tampil dua-duanya). */
export function matchesSections(value: string, selected: readonly string[]): boolean {
  return selected.length === 0 || selected.includes(value);
}

export function sectionFilterLabel(selected: readonly string[]): string {
  if (selected.length === 0) return "Semua Section";
  return `Section: ${selected.join(", ")}`;
}

/**
 * Filter Section multi-pilih satu sistem untuk semua halaman (Enggi, 21 Des 2026):
 * checkbox di popup, bisa centang PDL + PPS sekaligus, popup tetap terbuka sampai
 * Selesai/klik luar. Ukuran trigger = standar tombol (fieldTriggerClass),
 * label lengkap, pilihan terpilih terbaca di trigger.
 */
export function SectionMultiPicker({
  value,
  options,
  onChange,
  label = "Section",
}: {
  value: string[];
  options: string[];
  onChange: (value: string[]) => void;
  label?: string;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const bars = useFloatingBars(open, () => setOpen(false));
  const items = useMemo(
    () => BaseCombobox.createItems(options.map((option) => ({ value: option, label: option })), {
      getValue: (option) => option.value,
      getLabel: (option) => option.label,
    }),
    [options],
  );
  const triggerText = value.length === 0 ? "Semua Section" : value.join(", ");
  const compactText = value.length === 0 ? "Semua Section" : value[0];

  return (
    <BaseCombobox.Root
      items={items}
      multiple
      open={open}
      onOpenChange={(next) => setOpen(next)}
      value={value}
      onValueChange={(next) => {
        if (Array.isArray(next)) onChange(next.filter((item): item is string => typeof item === "string"));
      }}
    >
      <Field>
        <FieldLabel htmlFor={id} className="mb-1">{label}</FieldLabel>
        <BaseCombobox.Trigger
          ref={bars.triggerRef as Ref<HTMLButtonElement>}
          id={id}
          aria-label={`${label}: ${triggerText}. Bisa pilih lebih dari satu Section.`}
          title={`${label}: ${triggerText}`}
          className={cn(fieldTriggerClass, "w-full")}
        >
          <span className={cn("min-w-0 truncate", value.length === 0 ? "text-muted" : "font-semibold")}>{compactText}</span>
          {value.length > 1 ? (
            <span className="shrink-0 h-[20px] rounded-md bg-soft px-1.5 py-0 text-[11px] leading-none whitespace-nowrap inline-flex items-center font-semibold tabular-nums text-steel">+{value.length-1}</span>
          ) : null}
          <ChevronDown className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
        </BaseCombobox.Trigger>
      </Field>
      <BaseCombobox.Portal>
        <BaseCombobox.Positioner
          sideOffset={5}
          align="start"
          collisionPadding={bars.collisionPadding}
          className="z-[80] w-[min(max(var(--anchor-width),19rem),calc(100vw-1rem))] max-w-[calc(100vw-1rem)]"
        >
          <BaseCombobox.Popup className="flex min-w-0 max-h-[min(24rem,var(--available-height,65dvh))] flex-col overflow-hidden rounded-2xl border border-line bg-card text-ink shadow-lg">
            <div className="flex shrink-0 items-center gap-2 border-b border-line bg-card px-2.5">
              <Search className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
              <BaseCombobox.Input
                autoFocus={options.length > 8}
                aria-label={`Cari ${label}`}
                placeholder="Cari Section"
                className="h-9 min-w-0 flex-1 bg-transparent text-[13px] font-medium outline-none placeholder:text-muted md:h-8"
              />
            </div>
            <p className="border-b border-line px-2.5 py-1.5 text-[11px] leading-snug text-muted">Centang Section. Kosong = semua.</p>
            <BaseCombobox.Empty className="px-2.5 py-2 text-center text-[13px] text-muted empty:hidden">Section tidak ditemukan.</BaseCombobox.Empty>
            <BaseCombobox.List className="min-h-0 flex-1 max-h-64 overflow-y-auto overscroll-contain p-2">
              {(option: { value: string; label: string }) => {
                const checked = value.includes(option.value);
                return (
                  <BaseCombobox.Item
                    key={option.value}
                    value={option.value}
                    title={option.label}
                    className="flex min-h-9 md:min-h-8 min-w-0 cursor-pointer items-center gap-2 rounded-xl border border-line mb-1.5 last:mb-0 px-2.5 py-1.5 text-[13px] text-ink outline-none ui-option data-[highlighted]:bg-soft data-[selected]:font-semibold"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border",
                        checked ? "border-steel bg-steel text-white" : "border-field bg-card text-transparent",
                      )}
                      style={{ height: 18, width: 18 }}
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={3} />
                    </span>
                    <span className="min-w-0 flex-1 whitespace-normal break-words leading-snug">{option.label}</span>
                  </BaseCombobox.Item>
                );
              }}
            </BaseCombobox.List>
            <div className="grid shrink-0 grid-cols-2 gap-1.5 border-t border-line p-2 [&>*]:w-full [&>*]:justify-center [&>*]:whitespace-nowrap">
              <button type="button" className={btnSecondary} disabled={value.length === 0} onClick={() => onChange([])}>
                Atur ulang
              </button>
              <button type="button" className={btnPrimary} onClick={() => setOpen(false)}>
                Selesai{value.length > 0 ? ` (${value.length})` : ""}
              </button>
            </div>
          </BaseCombobox.Popup>
        </BaseCombobox.Positioner>
      </BaseCombobox.Portal>
    </BaseCombobox.Root>
  );
}
