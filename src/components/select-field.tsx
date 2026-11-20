import { useId } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Field, FieldLabel } from "@/components/ui/field";

const EMPTY = "__kosong__";

/**
 * shadcn Select for short fixed lists (status, kategori, urutan). Radix Select cannot hold "" as a value,
 * so an empty option is mapped to a sentinel and back.
 */
export function SelectField({
  label,
  hideLabel = false,
  value,
  onChange,
  options,
  className,
  triggerClassName,
  labelClassName,
  disabled = false,
}: {
  label: string;
  hideLabel?: boolean;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  className?: string;
  triggerClassName?: string;
  labelClassName?: string;
  disabled?: boolean;
}) {
  const labelId = useId();
  return (
    <Field className={className}>
      <FieldLabel htmlFor={`${labelId}-trigger`} id={labelId} className={`${hideLabel ? "sr-only" : "mb-1.5"} ${labelClassName ?? ""}`}>
        {label}
      </FieldLabel>
      <Select disabled={disabled} value={value === "" ? EMPTY : value} onValueChange={(next) => onChange(next == null || next === EMPTY ? "" : next)}>
        <SelectTrigger id={`${labelId}-trigger`} aria-labelledby={labelId} className={triggerClassName}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value || EMPTY} value={option.value === "" ? EMPTY : option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}
