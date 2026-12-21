import { useId, useState } from "react";
import { CalendarDays } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { fieldTriggerClass } from "@/lib/button-style";
import { Field, FieldLabel } from "@/components/ui/field";
import { fromIsoDate, toIsoDate, formatDayLong } from "@/lib/date-iso";
import { cn } from "@/lib/cn";

/**
 * shadcn Date Picker (Popover + Calendar). Shows "17 Nov 2026" in every browser; the value stays an ISO
 * yyyy-mm-dd string for the server, exactly like the old <input type="date">.
 */
export function DatePicker({
  label,
  value,
  onChange,
  max,
  min,
  invalid,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  max?: string;
  min?: string;
  invalid?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const labelId = useId();
  const selected = fromIsoDate(value);
  const maxDate = fromIsoDate(max ?? "");
  const minDate = fromIsoDate(min ?? "");
  const disabled = [...(maxDate ? [{ after: maxDate }] : []), ...(minDate ? [{ before: minDate }] : [])];
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Field>
        <FieldLabel id={labelId} htmlFor={`${labelId}-trigger`} className="mb-1.5">
          {label}
        </FieldLabel>
        <PopoverTrigger id={`${labelId}-trigger`} aria-labelledby={`${labelId} ${labelId}-v`} aria-invalid={invalid || undefined} className={cn(fieldTriggerClass, "w-full")}>
          <span id={`${labelId}-v`} title={selected ? formatDayLong(selected) : undefined} className={cn("min-w-0 truncate", selected ? "" : "text-muted")}>
            {selected ? formatDayLong(selected) : "Pilih tanggal"}
          </span>
          <CalendarDays className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
        </PopoverTrigger>
      </Field>
      <PopoverContent align="start" collisionPadding={8} className="max-h-[calc(100dvh-1rem)] w-auto overflow-y-auto p-0">
        <Calendar
          mode="single"
          required
          selected={selected ?? undefined}
          defaultMonth={selected ?? maxDate ?? undefined}
          disabled={disabled}
          endMonth={maxDate ?? undefined}
          onSelect={(day) => {
            if (!day) return;
            onChange(toIsoDate(day));
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
