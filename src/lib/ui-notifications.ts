import type { Snapshot } from "@/lib/api";
import { eventChecks } from "@/lib/analytics";

export type OperationalNotice = {
  id: "overdue" | "cek-hm" | "urgent" | "check" | "missing-hm";
  title: string;
  detail: string;
  count: number;
  destination: "/monitoring" | "/";
  search?: { status: "OVERDUE" | "CEK HM" | "URGENT PREPARE" | "hm" };
  hash?: "catatan-dicek";
};

/**
 * Operational notices are derived from the current site's actual snapshot,
 * not unread chats or a fake push-notification inbox.
 * Alert cards are summaries, not persisted notifications/read receipts.
 */
export function operationalNotices(snapshot: Pick<Snapshot, "parts" | "events" | "units" | "today"> | null): OperationalNotice[] {
  if (!snapshot) return [];
  const installed = snapshot.parts.filter((part) => part.aktif);
  const overdue = installed.filter((part) => part.status === "OVERDUE").length;
  const cekHm = installed.filter((part) => part.status === "CEK HM").length;
  const urgent = installed.filter((part) => part.status === "URGENT PREPARE").length;
  const missingHm = installed.filter((part) => part.hmGanti == null).length;
  const checks = eventChecks(snapshot.events, snapshot.parts, snapshot.units, snapshot.today);
  const invalid = [...checks.values()].filter((check) => check !== "OK").length;
  const fmt = (n: number) => n.toLocaleString("id-ID");
  const result: OperationalNotice[] = [];
  if (overdue) result.push({
    id: "overdue", title: "Komponen lewat jadwal", detail: `${fmt(overdue)} komponen terpasang melewati jadwal ganti.`,
    count: overdue, destination: "/monitoring", search: { status: "OVERDUE" },
  });
  if (cekHm) result.push({
    id: "cek-hm", title: "HM perlu diperbarui", detail: `${fmt(cekHm)} komponen perkiraan jadwalnya lewat tetapi HM unit belum diperbarui.`,
    count: cekHm, destination: "/monitoring", search: { status: "CEK HM" },
  });
  if (urgent) result.push({
    id: "urgent", title: "Segera siapkan komponen", detail: `${fmt(urgent)} komponen masuk periode penggantian satu bulan.`,
    count: urgent, destination: "/monitoring", search: { status: "URGENT PREPARE" },
  });
  if (invalid) result.push({
    id: "check", title: "Catatan perlu diperiksa", detail: `${fmt(invalid)} catatan HM atau komponen perlu diperiksa.`,
    count: invalid, destination: "/", hash: "catatan-dicek",
  });
  if (missingHm) result.push({
    id: "missing-hm", title: "HM belum diisi", detail: `${fmt(missingHm)} komponen terpasang belum memiliki HM saat ganti.`,
    count: missingHm, destination: "/monitoring", search: { status: "hm" },
  });
  return result;
}
