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
  label, value, options, onChange, placeholder = "Cari", mono = false,
}: {
  label: string; value: string; options: ComboOption[];
  onChange: (value: string) => void; placeholder?: string; mono?: boolean;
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
      <FieldLabel htmlFor={id} className="mb-1">{label}</FieldLabel>
      <BaseCombobox.Trigger ref={bars.triggerRef as Ref<HTMLButtonElement>} id={id} title={selected?.label ?? placeholder} className={cn(fieldTriggerClass, "w-full")}>
        <span className={cn("min-w-0 truncate", selected ? (mono ? "font-medium" : "") : "text-muted")}>
          {selected?.label ?? placeholder}
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-muted" aria-hidden="true"/>
      </BaseCombobox.Trigger>
    </Field>
    <BaseCombobox.Portal>
      <BaseCombobox.Positioner sideOffset={5} align="start" collisionPadding={bars.collisionPadding} className="z-[80] w-[min(max(var(--anchor-width),18rem),calc(100vw-1rem))] max-w-[calc(100vw-1rem)]">
        <BaseCombobox.Popup className="flex min-w-0 max-h-[min(24rem,var(--available-height,65dvh))] flex-col overflow-hidden rounded-2xl border border-line bg-card text-ink shadow-lg">
          <div className="flex shrink-0 items-center gap-2 border-b border-line bg-card px-2.5">
            <Search className="h-4 w-4 shrink-0 text-muted" aria-hidden="true"/>
            <BaseCombobox.Input autoFocus={options.length > 8} aria-label={`Cari ${label}`} placeholder={placeholder} className="h-9 min-w-0 flex-1 bg-transparent text-[13px] font-medium md:h-8 outline-none placeholder:text-muted md:text-[13px]"/>
          </div>
          <BaseCombobox.Empty className="px-2.5 py-2 text-center text-[13px] text-muted empty:hidden">0 pilihan sesuai cari.</BaseCombobox.Empty>
          <BaseCombobox.List className="min-h-0 flex-1 max-h-72 overflow-y-auto overscroll-contain p-2">
            {(option: ComboOption) => <BaseCombobox.Item key={option.value} value={option.value}
              title={option.hint ? `${option.label} · ${option.hint}` : option.label} className="flex min-h-9 md:min-h-8 min-w-0 cursor-pointer items-center gap-2 rounded-xl border border-line mb-1.5 last:mb-0 px-2.5 py-1.5 text-[13px] text-ink outline-none ui-option data-[highlighted]:bg-soft data-[selected]:font-semibold data-[disabled]:pointer-events-none data-[disabled]:opacity-50">
              <span className="min-w-0 flex-1 whitespace-normal break-words leading-snug">{option.label}</span>
              {option.hint ? <span className="max-w-[42%] shrink-0 whitespace-normal break-words text-right text-xs leading-snug text-ink/70">{option.hint}</span> : null}
              <Check className={cn("h-4 w-4 shrink-0 text-steel", option.value === value ? "opacity-100" : "opacity-0")} aria-hidden="true"/>
            </BaseCombobox.Item>}
          </BaseCombobox.List>
        </BaseCombobox.Popup>
      </BaseCombobox.Positioner>
    </BaseCombobox.Portal>
  </BaseCombobox.Root>;
}
