import type { StatusName } from "@/lib/engine";

export const STATUS_LABEL: Record<StatusName, string> = {
  AMAN: "Aman",
  "PREPARE PART": "Siapkan part (≤2 bulan)",
  "URGENT PREPARE": "Segera siapkan (≤1 bulan)",
  "CEK HM": "Perbarui HM",
  OVERDUE: "Lewat target HM",
};

