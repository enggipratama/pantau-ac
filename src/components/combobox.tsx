import { useId, useMemo, useState, type Ref } from "react";
import { useFloatingBars } from "@/lib/use-floating-bars";
import { Check, ChevronDown, Search } from "lucide-react";
import { Combobox as BaseCombobox } from "@base-ui/react/combobox";
import { fieldTriggerClass } from "@/lib/button-style";
import { Field, FieldLabel } from "@/components/ui/field";
import { cn } from "@/lib/cn";

export type ComboOption = { value: string; label: string; hint?: string };

/** Searchable select: Base UI Combobox with a search field inside the popup.
 * Preserves all existing option values and the controlled onChange API. */
export function Combobox({
  label, value, options, onChange, placeholder = "Cari", mono = false, hideLabel = false,
}: {
  label: string; value: string; options: ComboOption[];
  onChange: (value: string) => void; placeholder?: string; mono?: boolean; hideLabel?: boolean;
}) {
  const id = useId();
  const selected = options.find((option) => option.value === value);
  const items = useMemo(() => BaseCombobox.createItems(options, {
    getValue: (option) => option.value,
    getLabel: (option) => `${option.label} ${option.hint ?? ""}`,
  }), [options]);

  const [open, setOpen] = useState(false);
  const bars = useFloatingBars(open, () => setOpen(false));

  return <BaseCombobox.Root items={items} open={open} onOpenChange={(next) => setOpen(next)} value={value || null} onValueChange={(next) => {
    if (typeof next === "string") onChange(next);
  }}>
    <Field>
      <FieldLabel htmlFor={id} className={hideLabel ? "sr-only" : "mb-1.5"}>{label}</FieldLabel>
      <BaseCombobox.Trigger ref={bars.triggerRef as Ref<HTMLButtonElement>} id={id} data-slot="combobox-trigger" className={cn(fieldTriggerClass, "min-h-[44px] w-full text-base lg:min-h-[40px] lg:text-sm")}>
        <span className={cn("min-w-0 truncate", selected ? (mono ? "font-medium" : "") : "text-muted")}>
          {selected?.label ?? placeholder}
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-muted" aria-hidden="true"/>
      </BaseCombobox.Trigger>
    </Field>
    <BaseCombobox.Portal>
      <BaseCombobox.Positioner sideOffset={5} align="start" collisionPadding={bars.collisionPadding} className="z-[80] w-[min(var(--anchor-width),calc(100vw-1rem))] min-w-0 max-w-[calc(100vw-1rem)]">
        <BaseCombobox.Popup className="min-w-0 overflow-hidden rounded-xl border border-line bg-card text-ink shadow-lg">
          <div className="flex shrink-0 items-center gap-2 border-b border-line bg-card px-3">
            <Search className="h-4 w-4 shrink-0 text-muted" aria-hidden="true"/>
            <BaseCombobox.Input autoFocus aria-label={`Cari ${label}`} placeholder={placeholder} className="h-[44px] min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted lg:h-[40px] lg:text-sm"/>
          </div>
          <BaseCombobox.Empty className="px-3 py-3 text-left text-sm text-muted empty:hidden">Tidak ada pilihan yang cocok.</BaseCombobox.Empty>
          <BaseCombobox.List className="max-h-72 overflow-y-auto overscroll-contain p-2">
            {(option: ComboOption) => <BaseCombobox.Item key={option.value} value={option.value}
              title={option.hint ? `${option.label} · ${option.hint}` : option.label} data-slot="combobox-item" className="flex min-h-[44px] min-w-0 cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm text-ink outline-none lg:min-h-[40px] data-[highlighted]:bg-soft data-[selected]:font-semibold data-[disabled]:pointer-events-none data-[disabled]:opacity-50">
              <Check className={cn("h-4 w-4 shrink-0 text-steel", option.value === value ? "opacity-100" : "opacity-0")} aria-hidden="true"/>
              <span className="min-w-0 flex-1 truncate">{option.label}</span>
              {option.hint ? <span className="max-w-[42%] shrink-0 truncate text-xs text-muted">{option.hint}</span> : null}
            </BaseCombobox.Item>}
          </BaseCombobox.List>
        </BaseCombobox.Popup>
      </BaseCombobox.Positioner>
    </BaseCombobox.Portal>
  </BaseCombobox.Root>;
}
