import { validHmDate } from "./hm-quality.ts";
import type { PartRow, UnitRec } from "./engine";

/** Only the latest installed record of each unit+part on an active Master unit is
 * operational. Nonactive or missing Master units retain all replacement history,
 * but must not request parts or generate operational priorities. */
export function activeUnitInstalledParts<T extends Pick<PartRow,"cn"|"aktif">>(
  parts: readonly T[], units: readonly Pick<UnitRec,"cn"|"status">[],
): T[] {
  const active = new Set(units.filter(unit=>unit.status==="Aktif").map(unit=>unit.cn));
  return parts.filter(part=>part.aktif&&active.has(part.cn));
}

/** Forecast is a date still ahead of today; a confirmed HM limit or an
 * unverified reading is not a future estimate. Call on active installed rows. */
export function isFuturePartForecast(part: Pick<PartRow,"status"|"tglPlan">,today:string): boolean {
  return part.status!=null&&part.status!=="OVERDUE"&&part.status!=="CEK HM"&&
    part.tglPlan!=null&&validHmDate(part.tglPlan)&&part.tglPlan>today;
}
