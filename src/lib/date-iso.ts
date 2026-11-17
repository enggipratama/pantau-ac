import { format } from "date-fns";
import { formatDate } from "@/lib/format";

/** "2026-11-17" -> local Date at midnight (no UTC shift), or null. */
export function fromIsoDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Local Date -> "2026-11-17". */
export function toIsoDate(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

/** "17 Nov 2026", the same Indonesian short months as everywhere else in the app (Agu, Okt, Des). */
export function formatDayLong(date: Date): string {
  return formatDate(toIsoDate(date));
}
