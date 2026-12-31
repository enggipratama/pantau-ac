import { formatAvg } from "@/lib/format";
import type { PartRow } from "@/lib/engine";

type PlanInputs = Pick<PartRow, "hmGanti" | "aktual" | "spoHm" | "avg"> & Partial<Pick<PartRow,"hmTerakhir" | "avgSumber" | "kategori" | "hmQualityIssue">>;

/** The actual prerequisites used by buildReport, not a guess from a blank cell. */
export function missingPartData(part: PlanInputs): string[] {
  const reasons: string[] = [];
  if (part.hmGanti == null) reasons.push("HM saat ganti belum diisi");
  else if (part.hmQualityIssue) reasons.push(part.hmQualityIssue);
  else if (part.aktual == null) reasons.push("HM terbaru perlu dicek");
  if (part.spoHm == null || part.spoHm <= 0) reasons.push("Target umur part belum diisi");
  if (part.avg == null) reasons.push("Rata-rata HM/hari belum diisi");
  else if (!Number.isFinite(part.avg) || part.avg <= 0 || part.avg > 24) reasons.push(part.avg > 24 ? "Rata-rata HM/hari maksimal 24" : "Rata-rata HM/hari harus lebih dari 0");
  return reasons;
}

export function missingPartDataText(part: PlanInputs): string {
  const reasons = missingPartData(part);
  return reasons.length ? reasons.join(" · ") : "Periksa catatan dan target HM";
}

/** Explain the actual rate selected by buildReport, not the measured historical rate. */
export function partPlanRateText(part: Pick<PartRow, "avg" | "avgSumber" | "kategori">): string {
  const valid = part.avg != null && Number.isFinite(part.avg) && part.avg > 0 && part.avg <= 24;
  if (part.avgSumber === "unit" && valid) return formatAvg(part.avg) + " HM/hari · Khusus unit";
  if (part.avgSumber === "kategori") {
    const category = part.kategori.trim() || "Master Kategori";
    return valid
      ? formatAvg(part.avg) + " HM/hari · Kategori " + category
      : (part.avg === 0 ? "0 HM/hari · Kategori " + category : "Kategori " + category) + " · Acuan belum valid";
  }
  return "Belum ada acuan yang valid";
}

/** Compact display for a preview; the detailed fact retains the rate source. */
export function compactPlanRate(part: Pick<PartRow, "avg" | "avgSumber" | "kategori">): string {
  return part.avg != null && Number.isFinite(part.avg) && part.avg > 0 && part.avg <= 24 && part.avgSumber !== "kosong"
    ? formatAvg(part.avg) + " HM/hari"
    : "Belum diisi";
}

export function partDataAction(part: PlanInputs): string {
  const actions: string[] = [];
  if (part.hmGanti == null) actions.push("Isi HM ganti di Catat");
  else if (part.hmQualityIssue) actions.push("Periksa riwayat HM di Validasi Data");
  else if (part.aktual == null) actions.push("Periksa HM terbaru di Catat");
  if (part.spoHm == null || part.spoHm <= 0) actions.push("Isi target HM di Master Part");
  if (part.avg == null || !Number.isFinite(part.avg) || part.avg <= 0 || part.avg > 24) {
    actions.push(part.avgSumber === "kategori" && part.kategori?.trim()
      ? "Isi HM/hari di Master Kategori " + part.kategori.trim() + " atau acuan khusus di Master Unit"
      : "Isi HM/hari di Master Unit atau Kategori");
  }
  return actions.length ? actions.join(" · ") : "Periksa catatan dan target HM";
}

export const DATA_INCOMPLETE_LABEL = "Data belum lengkap";
export const DATA_INCOMPLETE_HELP = "Status belum bisa ditentukan: periksa HM saat ganti, target umur part, dan rata-rata HM/hari.";

/** Absolute meter target; unlike target age this includes installation HM. */
export function absolutePartTarget(part: Pick<PartRow,"hmGanti"|"spoHm"|"hmQualityIssue">): number | null {
  return !part.hmQualityIssue && part.hmGanti != null && Number.isFinite(part.hmGanti) && part.hmGanti >= 0 && part.spoHm != null && Number.isFinite(part.spoHm) && part.spoHm > 0 ? part.hmGanti + part.spoHm : null;
}

export function partTargetDateLabel(part: Pick<PartRow,"status"|"targetDateBasis">): string {
  return part.status === "OVERDUE" ? part.targetDateBasis === "observed" ? "Target tercatat" : part.targetDateBasis === "interpolated" ? "Estimasi target tercapai" : "Tanggal target" : "Perkiraan ganti";
}
