import { MONTH_SHORT } from "@/lib/insights";

export type PeriodSpan = "semua" | "tahun" | "bulan";

function chip(active: boolean) {
  return `inline-flex min-h-11 shrink-0 items-center rounded-md px-3 text-sm font-medium ${
    active ? "bg-steel text-steel-ink" : "bg-card text-ink ring-1 ring-line"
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
    <div className="space-y-2">
      <div className="nav-scroll flex gap-1.5 overflow-x-auto">
        <button type="button" className={chip(span === "semua")} onClick={() => onSpan("semua")}>
          Semua tahun
        </button>
        {years.map((item) => (
          <button
            key={item}
            type="button"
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
        <div className="nav-scroll flex gap-1.5 overflow-x-auto">
          <button type="button" className={chip(span === "tahun")} onClick={() => onSpan("tahun")}>
            Setahun
          </button>
          {MONTH_SHORT.map((label, index) => (
            <button
              key={label}
              type="button"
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
  );
}
