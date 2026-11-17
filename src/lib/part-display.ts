import { daysFrom } from "@/lib/insights";
import type { PartRow } from "@/lib/engine";

/**
 * Numbers for the Daftar card. The engine keeps Excel's clamped values
 * (umur aktual and sisa HM never below 0, sisa hari counted from the base
 * date), which read as "0 HM, 0%, sisa 0 hari" on a part that is long overdue
 * or whose unit HM has not been updated since install. The card shows today's
 * view instead: estimated wear when HM is stale, signed remaining HM, and
 * signed days to the planned date (negative = overdue).
 */
export type CardNumbers = {
  used: number | null;
  estimated: boolean;
  percent: number | null;
  sisaHm: number | null;
  sisaHari: number | null;
};

export function cardNumbers(part: PartRow, today: string): CardNumbers {
  const hmUpdated =
    part.hmTerakhir != null &&
    part.hmGanti != null &&
    (part.hmTerakhir > part.hmGanti || (part.tglHm != null && part.tglHm > part.tglGanti));
  const estimated = !hmUpdated && part.estimasi != null && part.estimasi > (part.aktual ?? 0);
  const used = estimated ? part.estimasi : part.aktual;
  const spo = part.spoHm && part.spoHm > 0 ? part.spoHm : null;
  return {
    used,
    estimated,
    percent: spo != null && used != null ? Math.round((used / spo) * 100) : null,
    sisaHm: spo != null && used != null ? Math.round(spo - used) : part.sisaHm,
    sisaHari: part.tglPlan ? daysFrom(today, part.tglPlan) : null,
  };
}

/** "-32 hari" for overdue, "14 hari" ahead. */
export function signedDays(days: number | null): string {
  if (days == null) return "-";
  return `${days < 0 ? "−" : ""}${Math.abs(days).toLocaleString("id-ID")} hari`;
}

export function signedHm(value: number | null): string {
  if (value == null) return "-";
  return `${value < 0 ? "−" : ""}${Math.abs(Math.round(value)).toLocaleString("id-ID")}`;
}
