import type { Sql } from "@/lib/db";
import type { AuditEntry } from "@/lib/access.server";
import { lockEvents, queueLegacyMechanics, readMasters } from "@/lib/import-run";
import {
  planHistorical,
  type HistoricalRow,
  type ActivityDecision,
  type ReconcileGroup,
} from "@/lib/historical-reconcile";

export type HistoricalInput = {
  site: string;
  filename: string;
  rows: HistoricalRow[];
  from: string;
  to: string;
  decisions?: ActivityDecision[];
};

export async function readReconciliation(
  tx: Sql,
  siteId: number,
  data: HistoricalInput,
  today: string,
) {
  // All event writers (including PS/backlog/post-service) share this lock.
  await lockEvents(tx, siteId);
  const masters = await readMasters(tx, siteId);
  const references = await tx<{ id: number }>`
    select source_event_id as id from ps_service_plans where site_id=${siteId} and source_event_id is not null
    union select completed_event_id from part_backlogs where site_id=${siteId} and completed_event_id is not null
    union select replacement_event_id from post_service_reviews where site_id=${siteId}
  `;
  const groups = planHistorical(
    data.rows,
    { ...masters, protectedIds: references.map((r) => Number(r.id)) },
    data.from,
    data.to,
    today,
    data.decisions,
  );
  return {
    groups,
    events: masters.events,
    partOptions: masters.components
      .filter((c) => c.status === "Aktif")
      .map((c) => c.nama)
      .sort(),
  };
}

export async function reconciliationSignature(
  siteId: number,
  data: HistoricalInput,
  groups: ReconcileGroup[],
) {
  const { createHash } = await import("node:crypto");
  return createHash("sha256")
    .update(
      JSON.stringify([siteId, data.filename, data.from, data.to, data.decisions ?? [], groups]),
    )
    .digest("hex");
}

/** All writes and audit occur inside the caller's transaction and event lock. */
export async function persistReconciliation(
  tx: Sql,
  siteId: number,
  data: HistoricalInput & { reason: string },
  selected: ReconcileGroup[],
  after: (tx: Sql, entry: Omit<AuditEntry, "viewer">) => Promise<void>,
) {
  let updated = 0,
    added = 0;
  const newIds: number[] = [];
  for (const group of selected) {
    const results = [];
    for (const change of group.changes) {
      const e = change.after;
      if (change.before) {
        const rows = await tx<{
          id: number;
        }>`update events set tanggal=${e.tanggal},hm=${e.hm},problem=${e.problem}
              where site_id=${siteId} and id=${change.before.id} returning id`;
        if (rows.length !== 1) throw new Error("Catatan berubah. Tinjau kembali.");
        updated++;
        results.push({ id: Number(rows[0].id), ...e });
      } else {
        const rows = await tx<{
          id: number;
        }>`insert into events(site_id,jenis,cn_unit,tanggal,hm,komponen,problem,mechanic_name,note)
              values(${siteId},${e.jenis},${e.cn},${e.tanggal},${e.hm},${e.komponen},${e.problem},${e.mechanicName ?? null},${e.note ?? ""}) returning id`;
        const id = Number(rows[0].id);
        newIds.push(id);
        added++;
        results.push({ id, ...e });
      }
    }
    await after(tx, {
      siteId,
      aksi: "rekonsiliasi",
      entitas: "event",
      entitasId: group.cn,
      ringkasan: `Rekonsiliasi Historical ${group.cn} ${group.tanggal}: ${group.changes.length} catatan`,
      before: group.current,
      after: {
        events: results,
        filename: data.filename,
        source: group.source,
        reason: data.reason,
        warnings: group.warnings,
        classification: group.activityKind,
        decision: group.decision ?? null,
      },
    });
  }
  await queueLegacyMechanics(tx, siteId, newIds);
  return { ok: true as const, updated, added, groups: selected.length };
}
