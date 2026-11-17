import { MONTH_SHORT } from "@/lib/insights";
import { SelectField } from "@/components/select-field";

export type PeriodSpan = "semua" | "tahun" | "bulan";

const MONTH_LONG = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

/** Toggle chips (md and up): one container style for every "pick one" control, inactive border border-field (>=3:1). */
function chip(active: boolean) {
  return `inline-flex min-h-11 shrink-0 items-center rounded-lg border px-3 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel ${
    active ? "border-steel bg-steel text-white" : "border-field bg-card text-ink hover:bg-soft"
  }`;
}

export function PeriodPicker({
  years,
  year,
  span,
  monthNum,
  onYear,
  onSpan,
  onMonth,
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
    <>
      {/* Phones: two compact Selects on one row instead of ~6 rows of chips. */}
      <div className="grid grid-cols-2 gap-2 md:hidden">
        <SelectField
          label="Tahun"
          hideLabel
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
        {span === "semua" ? (
          <p className="flex h-11 items-center px-1 text-xs text-muted">Per tahun</p>
        ) : (
          <SelectField
            label="Bulan"
            hideLabel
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
          />
        )}
      </div>
      <div className="hidden space-y-2 md:block">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Tahun">
          <button type="button" aria-pressed={span === "semua"} className={chip(span === "semua")} onClick={() => onSpan("semua")}>
            Semua tahun
          </button>
          {years.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={span !== "semua" && year === item}
              className={chip(span !== "semua" && year === item)}
              onClick={() => {
                onYear(item);
                if (span === "semua") onSpan("tahun");
              }}
            >
              {item}
            </button>
          ))}
        </div>
        {span === "semua" ? null : (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Bulan">
            <button type="button" aria-pressed={span === "tahun"} className={chip(span === "tahun")} onClick={() => onSpan("tahun")}>
              Setahun
            </button>
            {MONTH_SHORT.map((label, index) => (
              <button
                key={label}
                type="button"
                aria-pressed={span === "bulan" && monthNum === index + 1}
                className={chip(span === "bulan" && monthNum === index + 1)}
                onClick={() => {
                  onMonth(index + 1);
                  onSpan("bulan");
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
