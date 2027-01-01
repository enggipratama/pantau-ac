import type {
  ActivityDecision,
  ActivityKind,
  ReconcileGroup,
  ReconcileStatus,
  ProposedEvent,
  HistoricalRow,
} from "@/lib/historical-reconcile";
import type { EventRec } from "@/lib/engine";

function group(i: number, status: ReconcileStatus, decisions: ActivityDecision[]): ReconcileGroup {
  const cn = "DT030-" + String(i).padStart(4, "0");
  const date = "2026-08-01";
  const key = JSON.stringify([cn, date]);
  const unresolved = status === "review";
  const decision = decisions.find((d) => d.key === key);
  const detectedParts =
    !unresolved && status !== "app-only" && i % 2 === 0 ? ["RECEIVER DRIER"] : [];
  const historicalParts = [...detectedParts, ...(decision?.parts ?? [])];
  const activityKind: ActivityKind =
    status === "app-only"
      ? "app-only"
      : decision
        ? decision.kind
        : unresolved
          ? "uncertain"
          : detectedParts.length
            ? "replace"
            : "hm";
  const source: HistoricalRow = {
    cn,
    tanggal: date,
    hm: 16000,
    sheet: "AGS 26",
    row: i + 4,
    problem: "PS 2000",
    activity: unresolved
      ? "FILTER PERLU KONFIRMASI"
      : detectedParts.length
        ? "REPLACE RECEIVER DRIER"
        : "Maintenance Component AC",
    mechanic: "MEKANIK A",
  };
  const after: ProposedEvent = {
    cn,
    tanggal: source.tanggal,
    hm: source.hm!,
    jenis: historicalParts.length ? "GANTI KOMPONEN" : "UPDATE HM",
    komponen: historicalParts[0] ?? null,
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
  const resolvedStatus: ReconcileStatus = unresolved && decision ? "insert" : status;
  return {
    key,
    cn,
    tanggal: source.tanggal,
    status: resolvedStatus,
    source: status === "app-only" ? [] : [source],
    current: status === "insert" || unresolved ? [] : [before],
    changes:
      resolvedStatus === "insert"
        ? [{ before: null, after }]
        : resolvedStatus === "update"
          ? [{ before, after }]
          : [],
    warnings:
      unresolved && !decision
        ? [
            "Part perlu konfirmasi: FILTER",
            "Aktivitas baru berisi part yang belum dapat dipetakan; periksa manual.",
          ]
        : [],
    activityKind,
    historicalParts,
    detectedParts,
    unresolvedActivities: unresolved ? [source.activity] : [],
    decision,
  };
}
export async function previewHistoricalReconciliation({
  data,
}: {
  data: { decisions?: ActivityDecision[] };
}) {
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
    for (let i = 0; i < count; i++) groups.push(group(groups.length, status, data.decisions ?? []));
  }
  return {
    ok: true as const,
    groups,
    signature: "fixture-only",
    partOptions: ["RECEIVER DRIER", "V-BELT", "AIR FILTER"],
  };
}
export async function applyHistoricalReconciliation() {
  throw new Error("Layout fixture must never save reconciliation data.");
}
