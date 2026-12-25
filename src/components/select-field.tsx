import { useId } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { Field, FieldLabel } from "@/components/ui/field";

const EMPTY = "__kosong__";

/**
 * Base UI select for short lists. The sentinel is internal only;
 * the trigger renders a human-readable label for empty filters.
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
    <Field className={`${hideLabel ? "relative" : ""} ${className ?? ""}`}>
      <FieldLabel htmlFor={`${labelId}-trigger`} id={labelId} className={`${hideLabel ? "sr-only" : "mb-1"} ${labelClassName ?? ""}`}>
        {label}
      </FieldLabel>
      <Select disabled={disabled} value={value === "" ? EMPTY : value} onValueChange={(next) => onChange(next == null || next === EMPTY ? "" : next)}>
        <SelectTrigger id={`${labelId}-trigger`} aria-labelledby={labelId} className={triggerClassName}>
          <span className="block min-w-0 truncate" title={options.find((option) => option.value === value)?.label}>{options.find((option) => option.value === value)?.label ?? options.find((option) => option.value === "")?.label ?? "Pilih opsi"}</span>
        </SelectTrigger>
        <SelectContent>
          {options.length === 0 ? (
            <SelectItem value="__tidak_ada__" disabled>Tidak ada pilihan</SelectItem>
          ) : null}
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
