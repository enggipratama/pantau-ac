import type {
  ReconcileGroup,
  ReconcileStatus,
  ProposedEvent,
  HistoricalRow,
} from "@/lib/historical-reconcile";
import type { EventRec } from "@/lib/engine";

function group(i: number, status: ReconcileStatus): ReconcileGroup {
  const cn = "DT030-" + String(i).padStart(4, "0");
  const source: HistoricalRow = {
    cn,
    tanggal: "2026-08-01",
    hm: 16000,
    sheet: "AGS 26",
    row: i + 4,
    problem: "PS 2000",
    activity: "REPLACE V-BELT, RECEIVER DRIER",
    mechanic: "MEKANIK A",
  };
  const after: ProposedEvent = {
    cn,
    tanggal: source.tanggal,
    hm: source.hm!,
    jenis: "GANTI KOMPONEN",
    komponen: "RECEIVER DRIER",
    problem: "PS 4 (2000 HM)",
    mechanicName: "MEKANIK A",
    note: "Pemeriksaan pekerjaan komponen",
  };
  const before: EventRec = {
    ...after,
    id: i + 1,
    hm: 15750,
    problem: "PS 3 (1000 HM)",
    note: "Catatan asli tanpa perubahan",
  };
  return {
    key: cn,
    cn,
    tanggal: source.tanggal,
    status,
    source: status === "app-only" ? [] : [source],
    current: status === "insert" || status === "review" ? [] : [before],
    changes:
      status === "insert"
        ? [{ before: null, after }]
        : status === "update"
          ? [{ before, after }]
          : [],
    warnings:
      status === "review"
        ? [
            "Part perlu konfirmasi: FILTER",
            "Aktivitas baru berisi part yang belum dapat dipetakan; periksa manual.",
          ]
        : [],
  };
}
export async function previewHistoricalReconciliation() {
  const manual = new URLSearchParams(window.location.search).get("case") === "manual";
  const counts: [ReconcileStatus, number][] = manual
    ? [
        ["review", 980],
        ["match", 1025],
        ["app-only", 16],
      ]
    : [
        ["update", 17],
        ["insert", 7],
        ["review", 2],
        ["match", 3],
        ["app-only", 1],
      ];
  const groups: ReconcileGroup[] = [];
  for (const [status, count] of counts) {
    for (let i = 0; i < count; i++) groups.push(group(groups.length, status));
  }
  return { ok: true as const, groups, signature: "fixture-only" };
}
export async function applyHistoricalReconciliation() {
  throw new Error("Layout fixture must never save reconciliation data.");
}
