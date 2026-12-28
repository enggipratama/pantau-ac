import { formatDate } from "./format";

export function backlogDeleteConfirmed(value: string) {
  return value.trim().toUpperCase() === "HAPUS";
}

/** Keep the automatic target in step with required date until it is manually changed. */
export function requiredDateFields(requiredDate: string, targetDate: string, nextRequired: string) {
  return { requiredDate: nextRequired, targetDate: !targetDate || targetDate === requiredDate ? nextRequired : targetDate };
}

/** Preserve date-only calendar values; convert actual timestamps into site time (WITA). */
export function backlogDate(value: string | null | undefined, withTime = false): string {
  if (!value) return "—";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return formatDate(value);
  const d = new Date(value);
  if (!Number.isFinite(d.getTime())) return "—";
  const day = new Intl.DateTimeFormat("id-ID", { timeZone:"Asia/Makassar", day:"numeric", month:"short", year:"numeric" }).format(d);
  if (!withTime) return day;
  const clock = new Intl.DateTimeFormat("id-ID", { timeZone:"Asia/Makassar", hour:"2-digit", minute:"2-digit", hourCycle:"h23" }).format(d);
  return `${day} · ${clock} WITA`;
}
