import { CalendarRange, SlidersHorizontal } from "lucide-react";
import { SelectField } from "@/components/select-field";

export type PeriodSpan = "semua" | "tahun" | "bulan";

const MONTH_LONG = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

/** A single compact period panel, identical on phone, tablet and desktop. */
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
    <section aria-label="Filter periode laporan" className="rounded-2xl border border-line bg-card p-3 shadow-sm sm:p-4">
      <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink">
        <CalendarRange className="h-4 w-4 text-steel" aria-hidden="true" />
        Periode laporan
      </div>
      <div className="flex min-w-0 flex-wrap items-end gap-3">
        <SelectField
          className="min-w-[8.5rem] flex-1 sm:max-w-[13rem]"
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
          className="min-w-[8.5rem] flex-1 sm:max-w-[13rem]"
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
        <span className="inline-flex min-h-10 w-auto max-w-full items-center gap-2 rounded-xl bg-soft px-3 text-xs text-muted">
          <SlidersHorizontal className="h-4 w-4 shrink-0 text-steel" aria-hidden="true" />
          {span === "semua" ? "Ringkasan semua tahun" : span === "tahun" ? `Ringkasan tahun ${year}` : `${MONTH_LONG[monthNum - 1]} ${year}`}
        </span>
      </div>
    </section>
  );
}
