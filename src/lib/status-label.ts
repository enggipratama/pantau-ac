import type { StatusName } from "@/lib/engine";

export const STATUS_LABEL: Record<StatusName, string> = {
  AMAN: "Aman",
  "PREPARE PART": "Siapkan",
  "URGENT PREPARE": "Segera",
  OVERDUE: "Lewat",
};


/** Makna utuh untuk title/aria-label badge 1 kata. */
export const STATUS_LABEL_FULL: Record<StatusName, string> = {
  AMAN: "Aman",
  "PREPARE PART": "Siapkan part",
  "URGENT PREPARE": "Segera siapkan",
  OVERDUE: "Lewat jadwal",
};
