import { activeUnitInstalledParts } from "@/lib/operational-parts";
import { STATUS_LABEL } from "@/lib/status-label";
import type { Snapshot } from "@/lib/api";
import { validateData, type ValidationInput } from "@/lib/data-validation";

export type OperationalNotice = {
  id: "overdue" | "cek-hm" | "urgent" | "check" | "master-check" | "missing-data";
  title: string;
  detail: string;
  count: number;
  destination: "/monitoring" | "/";
  search?: { status: "OVERDUE" | "CEK HM" | "URGENT PREPARE" | "data"; scope:"unit-aktif" };
  hash?: "catatan-dicek";
};

/**
 * Operational notices are derived from the current site's actual snapshot,
 * not unread chats or a fake push-notification inbox.
 * Alert cards are summaries, not persisted notifications/read receipts.
 */
export function operationalNotices(snapshot: (ValidationInput & Pick<Snapshot, "parts" | "thresholds">) | null): OperationalNotice[] {
  if (!snapshot) return [];
  const installed = activeUnitInstalledParts(snapshot.parts,snapshot.units);
  const overdue = installed.filter((part) => part.status === "OVERDUE").length;
  const cekHm = installed.filter((part) => part.status === "CEK HM").length;
  const urgent = installed.filter((part) => part.status === "URGENT PREPARE").length;
  const missingData = installed.filter((part) => part.status == null).length;
  const findings = validateData(snapshot);
  const invalid = findings.filter(row=>row.event).length;
  const invalidMaster = findings.length-invalid;
  const fmt = (n: number) => n.toLocaleString("id-ID");
  const result: OperationalNotice[] = [];
  if (overdue) result.push({
    id: "overdue", title: STATUS_LABEL.OVERDUE, detail: `${fmt(overdue)} part perlu diganti.`,
    count: overdue, destination: "/monitoring", search: { status: "OVERDUE", scope:"unit-aktif" },
  });
  if (cekHm) result.push({
    id: "cek-hm", title: STATUS_LABEL["CEK HM"], detail: `${fmt(cekHm)} part perlu cek HM.`,
    count: cekHm, destination: "/monitoring", search: { status: "CEK HM", scope:"unit-aktif" },
  });
  if (urgent) result.push({
    id: "urgent", title: STATUS_LABEL["URGENT PREPARE"], detail: `${fmt(urgent)} part perlu segera disiapkan.`,
    count: urgent, destination: "/monitoring", search: { status: "URGENT PREPARE", scope:"unit-aktif" },
  });
  if (invalid) result.push({
    id: "check", title: "Catatan perlu dicek", detail: `${fmt(invalid)} catatan perlu dicek.`,
    count: invalid, destination: "/", hash: "catatan-dicek",
  });
  if (invalidMaster) result.push({
    id:"master-check",title:"Master perlu dicek",detail:`${fmt(invalidMaster)} unit perlu dicek.`,count:invalidMaster,destination:"/",hash:"catatan-dicek",
  });
  if (missingData) result.push({
    id: "missing-data", title: "Data belum lengkap", detail: `${fmt(missingData)} part belum lengkap.`,
    count: missingData, destination: "/monitoring", search: { status: "data", scope:"unit-aktif" },
  });
  return result;
}
