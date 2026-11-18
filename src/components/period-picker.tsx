import { CalendarRange, SlidersHorizontal } from "lucide-react";
import { SelectField } from "@/components/select-field";

export type PeriodSpan = "semua" | "tahun" | "bulan";

const MONTH_LONG = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

/** Independent year/month controls with a concise period summary. */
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
    <section aria-label="Filter periode laporan" className="min-w-0 space-y-3">
      <div className="flex items-center gap-2 text-sm font-bold text-ink">
        <CalendarRange className="h-4 w-4 text-steel" aria-hidden="true" />
        Periode laporan
      </div>
      <div className="grid min-w-0 grid-cols-2 items-stretch gap-2.5 sm:grid-cols-[repeat(2,minmax(0,13rem))_auto] sm:items-center">
        <SelectField
          className="min-w-0 rounded-xl border border-line bg-card p-2.5 shadow-sm"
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
          className="min-w-0 rounded-xl border border-line bg-card p-2.5 shadow-sm"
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
        <span className="col-span-2 inline-flex min-h-9 w-fit max-w-full items-center gap-2 rounded-lg bg-soft px-3 text-xs leading-snug text-muted sm:col-span-1">
          <SlidersHorizontal className="h-4 w-4 shrink-0 text-steel" aria-hidden="true" />
          {span === "semua" ? "Ringkasan semua tahun" : span === "tahun" ? `Ringkasan tahun ${year}` : `${MONTH_LONG[monthNum - 1]} ${year}`}
        </span>
      </div>
    </section>
  );
}
