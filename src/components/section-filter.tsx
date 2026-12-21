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
 * Pilihan section unik terurut HANYA dari baris data site aktif yang diteruskan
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
  if (selected.length === 0) return "Semua section";
  return `Section: ${selected.join(", ")}`;
}

/**
 * Filter Section multi-pilih satu sistem untuk semua halaman (Enggi, 21 Des 2026):
 * checkbox di popup, bisa centang PDL + PPS sekaligus, popup tetap terbuka sampai
 * Selesai/klik luar. Ukuran trigger = standar dropdown Periode laporan (fieldTriggerClass),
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
  const triggerText = value.length === 0 ? "Semua section" : value.join(", ");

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
        <FieldLabel htmlFor={id} className="mb-1.5">{label}</FieldLabel>
        <BaseCombobox.Trigger
          ref={bars.triggerRef as Ref<HTMLButtonElement>}
          id={id}
          aria-label={`${label}: ${triggerText}. Bisa pilih lebih dari satu section.`}
          title={`${label}: ${triggerText}`}
          className={cn(fieldTriggerClass, "w-full")}
        >
          <span className={cn("min-w-0 truncate", value.length === 0 ? "text-muted" : "font-semibold")}>{triggerText}</span>
          {value.length > 1 ? (
            <span className="shrink-0 rounded-md bg-soft px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-steel">{value.length}</span>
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
          <BaseCombobox.Popup className="min-w-0 overflow-hidden rounded-xl border border-line bg-card text-ink shadow-lg">
            <div className="flex shrink-0 items-center gap-2 border-b border-line bg-card px-3">
              <Search className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
              <BaseCombobox.Input
                autoFocus
                aria-label={`Cari ${label}`}
                placeholder="Cari section"
                className="h-10 min-w-0 flex-1 bg-transparent text-[13px] font-medium outline-none placeholder:text-muted md:h-9"
              />
            </div>
            <p className="border-b border-line px-3 py-1.5 text-[11px] leading-snug text-muted">
              Centang satu atau lebih section di site aktif sekaligus.
            </p>
            <BaseCombobox.Empty className="px-3 py-3 text-center text-[13px] text-muted empty:hidden">
              Tidak ada section yang cocok.
            </BaseCombobox.Empty>
            <BaseCombobox.List className="max-h-64 overflow-y-auto overscroll-contain p-2">
              {(option: { value: string; label: string }) => {
                const checked = value.includes(option.value);
                return (
                  <BaseCombobox.Item
                    key={option.value}
                    value={option.value}
                    title={option.label}
                    className="flex min-h-9 min-w-0 cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] text-ink outline-none data-[highlighted]:bg-soft data-[selected]:font-semibold"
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
            <div className="grid auto-cols-fr grid-flow-col items-stretch gap-1.5 border-t border-line p-2 [&>*]:h-full [&>*]:min-h-[2.625rem] [&>*]:w-full [&>*]:justify-center max-md:[&>*]:min-h-[2.75rem]">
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
