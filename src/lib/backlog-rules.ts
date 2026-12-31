import { formatDate } from "./format";
import { parseStrictInteger } from "./strict-numbers";
import { isRealIsoDate } from "./engine";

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

/** Raw user input stays raw until validation. Never round, clamp, coerce blanks to zero or accept decimals. */
export function backlogQuantity(value: string | number, min: number, max = 100000): number | null {
  const result=parseStrictInteger(value,{min,max});
  return result.kind==="valid"?result.value:null;
}

/** WITA calendar date of a real creation timestamp, not the viewer's local timezone. */
export function backlogWitaDay(value: string | Date): string {
  const d = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {timeZone:"Asia/Makassar",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(d);
  const get = (type: string) => parts.find(part=>part.type===type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** The WITA day the need was recorded is the normal evidence boundary.
 * requiredDate/targetDate are deadlines, not a claim about when the need began:
 * replacing before a future deadline is perfectly valid.
 */
export type BacklogHistoricalConsent = { confirmed?: boolean; reason?: string };
export function isBacklogHistoricalEvidence(eventDate: string, creationDay: string): boolean {
  return isRealIsoDate(eventDate) && isRealIsoDate(creationDay) && eventDate < creationDay;
}

export function backlogEvidenceChronologyIssue(eventDate: string, creationDay: string, consent?: BacklogHistoricalConsent): string | null {
  if (!isRealIsoDate(eventDate) || !isRealIsoDate(creationDay)) return "Tanggal bukti atau backlog tidak valid.";
  if (!isBacklogHistoricalEvidence(eventDate,creationDay)) return null;
  if (consent?.confirmed !== true || (consent.reason??"").trim().length < 3)
    return "Catatan ganti sebelum backlog dibuat. Konfirmasi pencatatan backlog terlambat dan isi alasan historis (minimal 3 karakter).";
  return null;
}

/** Do not silently rewrite old dates. Only newly assigned dates must pass the creation-day bound. */
export function backlogTargetIssue(value: string | null, creationDay: string, previous?: string | null): string | null {
  if (value && creationDay && value < creationDay && value !== previous)
    return "Tanggal target ganti tidak boleh sebelum tanggal backlog dibuat (WITA).";
  return null;
}

export function backlogCreateIssue(data: {cn:string;component:string;qtyNeeded:string|number;unitName:string;pic:string;targetDate:string|null},creationDay:string): string|null {
  if(!data.cn.trim() || !data.component.trim()) return "Unit dan part wajib diisi.";
  if(backlogQuantity(data.qtyNeeded,1)===null) return "Jumlah dibutuhkan harus bilangan bulat 1–100.000.";
  if(!data.unitName.trim()) return "Satuan part wajib diisi.";
  if(!data.pic.trim()) return "PIC (penanggung jawab) wajib diisi.";
  return backlogTargetIssue(data.targetDate,creationDay);
}

/** Partial purchasing receipts remain valid. A completed replacement may use other stock,
 * but the explanation is required and stored in audit history without changing receipt quantities. */
export function backlogCompletionIssue(qtyNeeded:number,qtyReceived:number,completionReason:string):string|null {
  return qtyReceived<qtyNeeded && completionReason.trim().length<3
    ? "Alasan penyelesaian wajib diisi jika jumlah diterima belum memenuhi kebutuhan (minimal 3 karakter)."
    : null;
}

export function backlogProgressIssue(data:{pic:string;receivedDelta:string|number;qtyNeeded:number;qtyReceived:number;procurementStatus:string;poNumber:string;workStatus:string;completionReason:string;targetDate:string|null;creationDay:string;previousTarget?:string|null}):string|null {
  if(!data.pic.trim()) return "PIC (penanggung jawab) wajib diisi.";
  const delta=backlogQuantity(data.receivedDelta,0,data.qtyNeeded-data.qtyReceived);
  if(delta===null) return `Jumlah penerimaan baru harus bilangan bulat 0–${data.qtyNeeded-data.qtyReceived}.`;
  const targetIssue=backlogTargetIssue(data.targetDate,data.creationDay,data.previousTarget);
  if(targetIssue) return targetIssue;
  const received=data.qtyReceived+delta;
  // Same quantity-derived semantics as the database write; ordered only refers to the pre-receipt state.
  if(received===0 && data.procurementStatus==="ordered" && !data.poNumber.trim())return "Nomor PO wajib diisi saat part dipesan.";
  return data.workStatus==="done"?backlogCompletionIssue(data.qtyNeeded,received,data.completionReason):null;
}
