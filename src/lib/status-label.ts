import type { StatusName } from "@/lib/engine";

/** Urutan status baku di semua halaman: Aman, Siapkan, Segera, Perbarui HM, Lewat. */
export const STATUS_ORDER: StatusName[] = ["AMAN", "PREPARE PART", "URGENT PREPARE", "CEK HM", "OVERDUE"];

/**
 * Label penuh untuk legenda, KPI hint, title, dan aria-label.
 * Band jadwal (bulan) tampil di sini, bukan di badge.
 */
export const STATUS_LABEL: Record<StatusName, string> = {
  AMAN: "Jadwal masih jauh (perkiraan)",
  "PREPARE PART": "Siapkan part",
  "URGENT PREPARE": "Segera siapkan",
  "CEK HM": "Perbarui HM",
  OVERDUE: "Target HM tercapai",
};

export const STATUS_EXPLANATION: Record<StatusName, string> = {
  AMAN: "Perkiraan ganti masih di luar batas persiapan site; bukan hasil inspeksi AC.",
  "PREPARE PART": "Perkiraan ganti masuk batas persiapan site.",
  "URGENT PREPARE": "Perkiraan ganti masuk batas segera atau sudah lewat.",
  "CEK HM": "Perkiraan ganti lewat dan HM terakhir lebih dari 7 hari.",
  OVERDUE: "Umur aktual part mencapai atau melewati target HM.",
};

/** Label badge: singkat, satu baris, tanpa band jadwal. */
export const STATUS_SHORT_LABEL: Record<StatusName, string> = {
  AMAN: "Jadwal jauh",
  "PREPARE PART": "Siapkan part",
  "URGENT PREPARE": "Segera siapkan",
  "CEK HM": "Perbarui HM",
  OVERDUE: "Target HM tercapai",
};

/** Site-specific forecast bands; never hardcode the default limits on another site. */
export function statusLabelsFor(prepareMonths:number,urgentMonths:number): Record<StatusName,string> {
  return {
    AMAN: `Jadwal jauh · >${prepareMonths} bulan`,
    "PREPARE PART": urgentMonths < prepareMonths ? `Siapkan part · >${urgentMonths}–${prepareMonths} bulan` : "Siapkan part · tidak ada rentang terpisah",
    "URGENT PREPARE": urgentMonths === 0 ? "Segera siapkan · jatuh tempo atau lewat" : `Segera siapkan · ≤${urgentMonths} bulan atau lewat`,
    "CEK HM": "Perbarui HM · perkiraan lewat, HM >7 hari",
    OVERDUE: "Target HM tercapai · HM aktual",
  };
}
