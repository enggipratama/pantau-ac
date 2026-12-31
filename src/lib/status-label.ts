import type { StatusName } from "@/lib/engine";

/** Urutan baku status operasional; kode engine tetap sama. */
export const STATUS_ORDER: StatusName[] = ["AMAN", "PREPARE PART", "URGENT PREPARE", "CEK HM", "OVERDUE"];

/** Status menyatakan tindakan berikutnya, bukan kondisi fisik atau keberhasilan target. */
export const STATUS_SHORT_LABEL: Record<StatusName, string> = {
  AMAN: "Pantau HM",
  "PREPARE PART": "Siapkan part",
  "URGENT PREPARE": "Segera siapkan",
  "CEK HM": "Cek HM",
  OVERDUE: "Ganti part",
};

export const STATUS_LABEL = STATUS_SHORT_LABEL;

export const STATUS_EXPLANATION: Record<StatusName, string> = {
  AMAN: "Belum masuk batas persiapan ganti. Pantau HM; bukan jaminan kondisi fisik part.",
  "PREPARE PART": "Perkiraan ganti masuk batas persiapan.",
  "URGENT PREPARE": "Perkiraan ganti dekat atau lewat; segera siapkan part.",
  "CEK HM": "Periksa HM yang tidak wajar atau perbarui HM jika perkiraan ganti lewat dan catatan lebih dari 7 hari.",
  OVERDUE: "Umur aktual mencapai atau melewati batas HM ganti (SPO).",
};
