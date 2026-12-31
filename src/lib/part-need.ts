import { isFuturePartForecast } from "@/lib/operational-parts";
import { isRealIsoDate, type PartRow } from "@/lib/engine";

/** The actual HM reading, not the estimated date, establishes a confirmed need. */
export function partitionPartNeed<T extends Pick<PartRow, "status" | "tglPlan">>(rows: T[], today: string, begin: string, end: string, rangeOK: boolean) {
  const confirmed: T[] = [], waiting: T[] = [], future: T[] = [], unknown: T[] = [], outside: T[] = [];
  for (const row of rows) {
    const date = row.tglPlan;
    if (row.status === "OVERDUE") confirmed.push(row);
    else if (row.status === "CEK HM" || (date && isRealIsoDate(date) && date <= today)) waiting.push(row);
    else if (!isFuturePartForecast(row,today)) unknown.push(row);
    else if (rangeOK && date! >= begin && date! <= end) future.push(row);
    else outside.push(row);
  }
  return { confirmed, waiting, future, unknown, outside };
}
