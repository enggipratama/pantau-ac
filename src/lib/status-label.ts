import type { StatusName } from "@/lib/engine";

/** Urutan baku status operasional; kode engine tetap sama. */
export const STATUS_ORDER: StatusName[] = ["AMAN", "PREPARE PART", "URGENT PREPARE", "CEK HM", "OVERDUE"];

/** Status menyatakan tindakan berikutnya, bukan kondisi fisik atau keberhasilan target. */
export const STATUS_SHORT_LABEL: Record<StatusName, string> = {
  AMAN: "Pantau HM",
  "PREPARE PART": "Siapkan part",
  "URGENT PREPARE": "Segera siapkan",
  "CEK HM": "Update HM",
  OVERDUE: "Ganti part",
};

export const STATUS_LABEL = STATUS_SHORT_LABEL;

export const STATUS_EXPLANATION: Record<StatusName, string> = {
  AMAN: "Belum masuk batas persiapan ganti. Pantau HM; bukan jaminan kondisi fisik part.",
  "PREPARE PART": "Perkiraan ganti masuk batas persiapan.",
  "URGENT PREPARE": "Perkiraan ganti dekat atau lewat; segera siapkan part.",
  "CEK HM": "Perkiraan ganti lewat; catatan HM lebih dari 7 hari.",
  OVERDUE: "Umur aktual mencapai atau melewati batas HM ganti (SPO).",
};

/** Batas perkiraan mengikuti pengaturan masing-masing site, bukan angka tetap. */
export function statusLabelsFor(prepareMonths:number,urgentMonths:number): Record<StatusName,string> {
  return {
    AMAN: `${STATUS_LABEL.AMAN} · estimasi >${prepareMonths} bulan`,
    "PREPARE PART": urgentMonths < prepareMonths ? `${STATUS_LABEL["PREPARE PART"]} · estimasi >${urgentMonths}–${prepareMonths} bulan` : "Siapkan part · tidak ada rentang terpisah",
    "URGENT PREPARE": urgentMonths === 0 ? "Segera siapkan · perkiraan hari ini atau lewat" : `Segera siapkan · perkiraan ≤${urgentMonths} bulan atau lewat`,
    "CEK HM": "Update HM · perkiraan lewat, HM >7 hari",
    OVERDUE: `${STATUS_LABEL.OVERDUE} · umur aktual ≥ batas HM`,
  };
}
