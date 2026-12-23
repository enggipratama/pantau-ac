import type { StatusName } from "@/lib/engine";

/** Urutan status baku di semua halaman: Aman, Siapkan, Segera, Perbarui HM, Lewat. */
export const STATUS_ORDER: StatusName[] = ["AMAN", "PREPARE PART", "URGENT PREPARE", "CEK HM", "OVERDUE"];

/**
 * Label penuh untuk legenda, KPI hint, title, dan aria-label.
 * Band jadwal (bulan) tampil di sini, bukan di badge.
 */
export const STATUS_LABEL: Record<StatusName, string> = {
  AMAN: "Aman · >2 bulan",
  "PREPARE PART": "Siapkan part · 1–2 bulan",
  "URGENT PREPARE": "Segera siapkan · ≤1 bulan",
  "CEK HM": "Perbarui HM",
  OVERDUE: "Lewat target HM",
};

/** Label badge: singkat, satu baris, tanpa band jadwal. */
export const STATUS_SHORT_LABEL: Record<StatusName, string> = {
  AMAN: "Aman",
  "PREPARE PART": "Siapkan part",
  "URGENT PREPARE": "Segera siapkan",
  "CEK HM": "Perbarui HM",
  OVERDUE: "Lewat target HM",
};
