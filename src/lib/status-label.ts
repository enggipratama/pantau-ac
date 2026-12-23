import type { StatusName } from "@/lib/engine";

export const STATUS_LABEL: Record<StatusName, string> = {
  AMAN: "Aman",
  "PREPARE PART": "Siapkan part",
  "URGENT PREPARE": "Segera siapkan part",
  "CEK HM": "Perbarui HM",
  OVERDUE: "Lewat target HM",
};

