import { CircleCheck, Clock, Gauge, OctagonX, TriangleAlert, type LucideIcon } from "lucide-react";
import type { StatusName } from "@/lib/engine";

/**
 * Status visuals. Fills climb a light-to-dark ladder (AMAN lightest, OVERDUE
 * darkest) so the states differ by lightness, not only hue; "Segera" is also
 * striped and every badge/legend carries an icon, so nothing relies on color alone.
 */
export const STATUS_FILL_CLASS: Record<StatusName, string> = {
  AMAN: "bg-s-aman",
  "PREPARE PART": "bg-s-prepare",
  "URGENT PREPARE": "bg-s-urgent hatch-urgent",
  "CEK HM": "bg-s-cekhm",
  OVERDUE: "bg-s-overdue",
};

export const STATUS_ICON: Record<StatusName, LucideIcon> = {
  AMAN: CircleCheck,
  "PREPARE PART": Clock,
  "URGENT PREPARE": TriangleAlert,
  "CEK HM": Gauge,
  OVERDUE: OctagonX,
};
