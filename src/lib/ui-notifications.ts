import { STATUS_LABEL } from "@/lib/status-label";
import type { Snapshot } from "@/lib/api";
import { DEFAULT_PLAN_THRESHOLDS } from "@/lib/engine";
import { eventChecks } from "@/lib/analytics";

export type OperationalNotice = {
  id: "overdue" | "cek-hm" | "urgent" | "check" | "missing-data";
  title: string;
  detail: string;
  count: number;
  destination: "/monitoring" | "/";
  search?: { status: "OVERDUE" | "CEK HM" | "URGENT PREPARE" | "data" };
  hash?: "catatan-dicek";
};

/**
 * Operational notices are derived from the current site's actual snapshot,
 * not unread chats or a fake push-notification inbox.
 * Alert cards are summaries, not persisted notifications/read receipts.
 */
export function operationalNotices(snapshot: Pick<Snapshot, "parts" | "events" | "units" | "today" | "thresholds"> | null): OperationalNotice[] {
  if (!snapshot) return [];
  const installed = snapshot.parts.filter((part) => part.aktif);
  const overdue = installed.filter((part) => part.status === "OVERDUE").length;
  const cekHm = installed.filter((part) => part.status === "CEK HM").length;
  const urgent = installed.filter((part) => part.status === "URGENT PREPARE").length;
  const missingData = installed.filter((part) => part.status == null).length;
  const checks = eventChecks(snapshot.events, snapshot.parts, snapshot.units, snapshot.today);
  const invalid = [...checks.values()].filter((check) => check !== "OK").length;
  const fmt = (n: number) => n.toLocaleString("id-ID");
  const result: OperationalNotice[] = [];
  if (overdue) result.push({
    id: "overdue", title: STATUS_LABEL.OVERDUE, detail: `${fmt(overdue)} part sudah mencapai atau melewati batas HM penggantian. Prioritaskan ganti part.`,
    count: overdue, destination: "/monitoring", search: { status: "OVERDUE" },
  });
  if (cekHm) result.push({
    id: "cek-hm", title: "Update HM", detail: `${fmt(cekHm)} part: perkiraan ganti lewat dan HM terakhir >7 hari.`,
    count: cekHm, destination: "/monitoring", search: { status: "CEK HM" },
  });
  if (urgent) result.push({
    id: "urgent", title: "Segera siapkan part", detail: `${fmt(urgent)} part: perkiraan ${snapshot.thresholds?.urgentMonths===0?"jatuh tempo atau lewat":`≤${snapshot.thresholds?.urgentMonths??DEFAULT_PLAN_THRESHOLDS.urgentMonths} bulan atau lewat`}.`,
    count: urgent, destination: "/monitoring", search: { status: "URGENT PREPARE" },
  });
  if (invalid) result.push({
    id: "check", title: "Catatan perlu dicek", detail: `${fmt(invalid)} catatan perlu dicek.`,
    count: invalid, destination: "/", hash: "catatan-dicek",
  });
  if (missingData) result.push({
    id: "missing-data", title: "Data belum lengkap", detail: `${fmt(missingData)} part belum memiliki status. Lihat data yang perlu dilengkapi.`,
    count: missingData, destination: "/monitoring", search: { status: "data" },
  });
  return result;
}
