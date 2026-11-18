import { CalendarRange } from "lucide-react";
import { SelectField } from "@/components/select-field";

export type PeriodSpan = "semua" | "tahun" | "bulan";

const MONTH_LONG = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

/** Compact period filter; selected dropdown values already indicate the active period. */
export function PeriodPicker({
  years, year, span, monthNum, onYear, onSpan, onMonth,
}: {
  years: number[];
  year: number;
  span: PeriodSpan;
  monthNum: number;
  onYear: (year: number) => void;
  onSpan: (span: PeriodSpan) => void;
  onMonth: (month: number) => void;
}) {
  return (
    <section aria-label="Filter periode laporan" className="w-full min-w-0 max-w-[31rem] rounded-xl border border-line bg-card p-3 shadow-sm sm:p-3.5">
      <div className="mb-3 flex items-center gap-2 text-sm font-semibold leading-5 tracking-tight text-ink">
        <CalendarRange className="h-4 w-4 shrink-0 text-steel" aria-hidden="true" />
        Periode laporan
      </div>
      <div className="grid min-w-0 grid-cols-2 items-end gap-2.5 sm:gap-3">
        <SelectField
          className="min-w-0 [&_[data-slot=select-trigger]]:h-11 [&_[data-slot=select-trigger]]:rounded-lg [&_[data-slot=select-trigger]]:text-sm [&_[data-slot=select-trigger]]:font-medium [&_[data-slot=select-trigger]]:shadow-none [&_[data-slot=select-trigger]]:px-2.5 [&_[id]]:text-xs"
          label="Tahun"
          value={span === "semua" ? "semua" : String(year)}
          onChange={(next) => {
            if (next === "semua") {
              onSpan("semua");
              return;
            }
            onYear(Number(next));
            if (span === "semua") onSpan("tahun");
          }}
          options={[{ value: "semua", label: "Semua tahun" }, ...years.map((item) => ({ value: String(item), label: String(item) }))]}
        />
        <SelectField
          className="min-w-0 [&_[data-slot=select-trigger]]:h-11 [&_[data-slot=select-trigger]]:rounded-lg [&_[data-slot=select-trigger]]:text-sm [&_[data-slot=select-trigger]]:font-medium [&_[data-slot=select-trigger]]:shadow-none [&_[data-slot=select-trigger]]:px-2.5 [&_[id]]:text-xs"
          label="Bulan"
          value={span === "bulan" ? String(monthNum) : "0"}
          onChange={(next) => {
            if (next === "0") {
              onSpan("tahun");
              return;
            }
            onMonth(Number(next));
            onSpan("bulan");
          }}
          options={[{ value: "0", label: "Setahun" }, ...MONTH_LONG.map((label, index) => ({ value: String(index + 1), label }))]}
          disabled={span === "semua"}
        />

      </div>
    </section>
  );
}
