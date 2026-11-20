import { useId, useMemo, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { fieldTriggerClass } from "@/lib/button-style";
import { Field, FieldLabel } from "@/components/ui/field";
import { cn } from "@/lib/cn";

export type ComboOption = { value: string; label: string; hint?: string };

const LIMIT = 60;

/**
 * shadcn Combobox (Popover + cmdk Command). Filtering is done here (contains, label + hint) and only the
 * first 60 matches are rendered, so ~500 units stay fast on phones.
 */
export function Combobox({
  label,
  value,
  options,
  onChange,
  placeholder = "Cari",
  mono = false,
}: {
  label: string;
  value: string;
  options: ComboOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  mono?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const labelId = useId();
  const selected = options.find((option) => option.value === value);
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((option) => `${option.label} ${option.hint ?? ""}`.toLowerCase().includes(q)) : options;
  }, [options, query]);
  const shown = matches.slice(0, LIMIT);

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <Field>
        <FieldLabel id={labelId} htmlFor={`${labelId}-trigger`} className="mb-1.5">
          {label}
        </FieldLabel>
        <PopoverTrigger
          id={`${labelId}-trigger`}
          role="combobox"
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-labelledby={`${labelId} ${labelId}-v`}
          className={fieldTriggerClass}
        >
          <span id={`${labelId}-v`} className={cn("min-w-0 truncate", selected ? (mono ? "font-medium" : "") : "text-muted")}>
            {selected ? selected.label : placeholder}
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
        </PopoverTrigger>
      </Field>
      <PopoverContent className="w-[min(var(--radix-popover-trigger-width),calc(100vw-1rem))] min-w-64 p-0">
        <Command shouldFilter={false} label={label}>
          <CommandInput autoFocus value={query} onValueChange={setQuery} placeholder={placeholder} aria-label={placeholder} />
          <CommandList>
            <CommandEmpty>Tidak ada yang cocok.</CommandEmpty>
            {shown.map((option) => (
              <CommandItem
                key={option.value}
                value={option.value}
                keywords={[option.label, option.hint ?? ""]}
                onSelect={() => {
                  onChange(option.value);
                  setOpen(false);
                  setQuery("");
                }}
              >
                <Check className={cn("h-4 w-4 shrink-0 text-steel", option.value === value ? "opacity-100" : "opacity-0")} aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate text-sm">{option.label}</span>
                {option.hint ? <span className="max-w-[45%] truncate text-xs text-muted">{option.hint}</span> : null}
              </CommandItem>
            ))}
            {matches.length > LIMIT ? (
              <p className="px-3 py-2 text-xs text-muted">
                {LIMIT} dari {matches.length.toLocaleString("id-ID")} ditampilkan. Ketik untuk menyaring.
              </p>
            ) : null}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
