import { useId, useMemo, useState, type Ref } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { Combobox as BaseCombobox } from "@base-ui/react/combobox";
import { fieldTriggerClass, btnSecondary, btnPrimary, dropdownOptionClass, choicePopupClass, choiceSearchRowClass, choiceSearchClass, choiceListClass } from "@/lib/button-style";
import { Field, FieldLabel } from "@/components/ui/field";
import { useFloatingBars } from "@/lib/use-floating-bars";
import { cn } from "@/lib/cn";
import { Badge } from "@/components/ui/badge";

export type MultiPickerOption = { value: string; label: string; hint?: string };

/** Shared multi-choice field for mechanic teams, Section and other filters. */
export function MultiPicker({
  value,
  options,
  onChange,
  label,
  emptyLabel,
  searchPlaceholder = `Cari ${label.toLowerCase()}`,
  guidance = "Centang semua pilihan yang sesuai.",
  noResults = "Tidak ada pilihan sesuai cari.",
  unavailableLabel = (value: string) => value,
  hideLabel = false,
}: {
  value: string[];
  options: MultiPickerOption[];
  onChange: (value: string[]) => void;
  label: string;
  emptyLabel: string;
  searchPlaceholder?: string;
  guidance?: string;
  noResults?: string;
  unavailableLabel?: (value: string) => string;
  hideLabel?: boolean;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const bars = useFloatingBars(open, () => setOpen(false));
  // Preserve and allow deselecting previous values that are no longer in the active list.
  const allOptions = useMemo(() => [...options, ...value.filter(v => !options.some(o => o.value === v)).map(v => ({ value: v, label: unavailableLabel(v), hint: "Tidak tersedia di daftar aktif" }))], [options, value, unavailableLabel]);
  const items = useMemo(
    () => BaseCombobox.createItems(allOptions, {
      getValue: (option) => option.value,
      getLabel: (option) => option.label+" "+(option.hint??""),
    }),
    [allOptions],
  );
  const selected=value.map(id=>allOptions.find(o=>o.value===id)?.label??unavailableLabel(id));
  const triggerText = selected.length === 0 ? emptyLabel : selected.join(", ");
  const compactText = selected.length === 0 ? emptyLabel : selected[0];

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
        <FieldLabel htmlFor={id} className={hideLabel?"sr-only":"mb-1"}>{label}</FieldLabel>
        <BaseCombobox.Trigger
          ref={bars.triggerRef as Ref<HTMLButtonElement>}
          id={id}
          data-slot="combobox-trigger"
          data-multiple="true"
          aria-label={`${label}: ${triggerText}. Bisa pilih lebih dari satu.`}
          title={`${label}: ${triggerText}`}
          className={cn(fieldTriggerClass, "w-full")}
        >
          <span className={cn("min-w-0 truncate", value.length === 0 ? "text-muted" : "font-semibold")}>{compactText}</span>
          {value.length > 1 ? (
            <Badge tone="info" className="tabular-nums">+{value.length-1}</Badge>
          ) : null}
          <ChevronDown className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
        </BaseCombobox.Trigger>
      </Field>
      <BaseCombobox.Portal>
        <BaseCombobox.Positioner
          sideOffset={5}
          align="start"
          collisionPadding={bars.collisionPadding}
          className="z-[80] w-[min(max(var(--anchor-width),18rem),calc(100vw-1rem))] max-w-[calc(100vw-1rem)]"
        >
          <BaseCombobox.Popup className={choicePopupClass}>
            <div className={choiceSearchRowClass}>
              <Search className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
              <BaseCombobox.Input
                autoFocus={options.length > 8}
                aria-label={`Cari ${label}`}
                placeholder={searchPlaceholder}
                onKeyDown={event=>{if(event.key==="Enter"&&!event.nativeEvent.isComposing&&!event.currentTarget.getAttribute("aria-activedescendant")){event.preventDefault();event.stopPropagation();event.preventBaseUIHandler();}}}
                className={choiceSearchClass}
              />
            </div>
            <p className="border-b border-line px-2.5 py-1.5 text-[11px] leading-snug text-muted">{guidance}</p>
            <BaseCombobox.Empty className="px-2.5 py-2 text-center text-[13px] text-muted empty:hidden">{noResults}</BaseCombobox.Empty>
            <BaseCombobox.List className={choiceListClass}>
              {(option: MultiPickerOption) => {
                const checked = value.includes(option.value);
                return (
                  <BaseCombobox.Item
                    key={option.value}
                    value={option.value}
                    className={cn(dropdownOptionClass, "justify-start gap-2")}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "flex size-[18px] shrink-0 items-center justify-center rounded border",
                        checked ? "border-steel bg-steel text-white" : "border-field bg-card text-transparent",
                      )}
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={3} />
                    </span>
                    <span className="min-w-0 flex-1 whitespace-normal break-words leading-snug">{option.label}{option.hint?<span className="block text-xs text-muted">{option.hint}</span>:null}</span>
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
