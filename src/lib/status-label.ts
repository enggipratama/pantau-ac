import type { StatusName } from "@/lib/engine";

export const STATUS_LABEL: Record<StatusName, string> = {
  AMAN: "Aman",
  "PREPARE PART": "Siapkan part (jadwal 1–2 bulan)",
  "URGENT PREPARE": "Segera siapkan part (jadwal ≤1 bulan)",
  "CEK HM": "Perbarui HM",
  OVERDUE: "Lewat target HM",
};

