import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as XLSX from "xlsx";
import {
  parseHistoricalBook,
  planHistorical,
  validateSelection,
  type HistoricalRow,
  type ReconcileMasters,
} from "@/lib/historical-reconcile";
import type { EventRec } from "@/lib/engine";

const TODAY = "2027-01-01",
  FROM = "2026-08-01",
  TO = "2026-12-31";
const source = (overrides: Partial<HistoricalRow> = {}): HistoricalRow => ({
  sheet: "AGS 26",
  row: 4,
  cn: "DT030-0001",
  tanggal: "2026-08-01",
  hm: 1000,
  problem: "PS 250",
  activity: "Maintenance Component AC",
  mechanic: "A",
  ...overrides,
});
const ev = (overrides: Partial<EventRec> = {}): EventRec => ({
  id: 1,
  cn: "DT030-0001",
  tanggal: "2026-08-01",
  hm: 1000,
  jenis: "UPDATE HM",
  komponen: null,
  problem: "PS 1 (250 HM)",
  mechanicName: "A",
  note: "existing note",
  ...overrides,
});
const master = (events: EventRec[] = [], protectedIds: number[] = []): ReconcileMasters => ({
  units: [{ cn: "DT030-0001", status: "Aktif" }],
  components: [
    { nama: "RECEIVER DRIER", status: "Aktif" },
    { nama: "THERMOSTAT", status: "Aktif" },
    { nama: "V-BELT", status: "Aktif" },
    { nama: "AIR FILTER", status: "Aktif" },
  ],
  problems: [{ nama: "PS 1 (250 HM)" }, { nama: "PS 2 (500 HM)" }],
  events,
  protectedIds,
});
const plan = (rows: HistoricalRow[], m: ReconcileMasters) =>
  planHistorical(rows, m, FROM, TO, TODAY);
describe("Historical MACO reconciliation", () => {
  it("reads monthly sheets and keeps original row references, skips POP/template", () => {
    const book = XLSX.utils.book_new();
    const data = [
      [
        "NO",
        "DATE",
        "SECTION",
        "TIME",
        null,
        null,
        null,
        "UNIT CODE",
        "HM",
        null,
        "ACTIVITY",
        null,
        null,
        "MECHANIC",
      ],
      [null, null, null, null, null, null, null, null, null, "LOCATION", "PROBLEM", "ACTIVITY"],
      ["Column1"],
      [
        1,
        46235,
        null,
        null,
        null,
        null,
        null,
        "DT030-0001",
        1000,
        null,
        "PS 250",
        "Maintenance Component AC",
        null,
        "A",
      ],
      [2, null, null, null, null, null, null, null, null, null, null, "Maintenance Component AC"],
    ];
    for (const name of ["POP", "TEMPLATE", "AGS 26"])
      XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(data), name);
    const rows = parseHistoricalBook(XLSX, book);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].row, 4);
    assert.equal(rows[0].sheet, "AGS 26");
    assert.equal(rows[0].hm, 1000);
  });
  it("recognizes PS aliases, calculates HM correction, preserves notes and mechanic", () => {
    const e = ev({ hm: 990, mechanicName: "Verified Name" });
    const [group] = plan([source()], master([e]));
    assert.equal(group.status, "update");
    assert.equal(group.changes[0].after.hm, 1000);
    assert.equal(group.changes[0].after.mechanicName, "Verified Name");
    assert.equal(group.changes[0].after.note, "existing note");
    assert.equal(group.changes[0].after.problem, e.problem);
  });
  it("inserts missing HM but does not insert a duplicate upon recheck", () => {
    const [g] = plan([source()], master());
    assert.equal(g.status, "insert");
    assert.equal(g.changes[0].after.jenis, "UPDATE HM");
    const saved = { ...g.changes[0].after, id: 1 };
    assert.equal(plan([source()], master([saved]))[0].status, "match");
  });
  it("reconciles unique date candidates only when HM and work also match", () => {
    const [g] = plan([source({ tanggal: "2026-08-03" })], master([ev()]));
    assert.equal(g.status, "update");
    assert.equal(g.changes[0].after.tanggal, "2026-08-03");
    const ambiguous = plan(
      [source({ tanggal: "2026-08-03" })],
      master([ev(), ev({ id: 2, tanggal: "2026-08-02" })]),
    );
    assert.equal(ambiguous.find((g) => g.tanggal === "2026-08-03")?.status, "review");
  });
  it("protects linked evidence and conflicting data", () => {
    const [linked] = plan([source({ hm: 1001 })], master([ev()], [1]));
    assert.equal(linked.status, "review");
    assert.equal(linked.changes.length, 0);
    const [conflict] = plan([source(), source({ row: 5, hm: 1010 })], master());
    assert.equal(conflict.status, "review");
    assert.equal(conflict.changes.length, 0);
    const groups = plan([source()], master([ev({ tanggal: "2026-08-02", hm: 900 })]));
    assert.equal(groups.find((g) => g.tanggal === "2026-08-01")?.status, "review");
  });
  it("maps only explicit replacement parts and does not guess thermistor or generic filter", () => {
    const [g] = plan([source({ activity: "REPLACE R.D, V-BELT" })], master());
    assert.equal(g.status, "insert");
    assert.deepEqual(
      g.changes.map((c) => c.after.komponen),
      ["RECEIVER DRIER", "V-BELT"],
    );
    for (const activity of [
      "REPLACE THERMISTOR",
      "REPLACE FILTER",
      "CLEAN FILTER AND REPLACE THERMOSTAT",
    ]) {
      const [uncertain] = plan([source({ activity })], master());
      assert.equal(uncertain.status, "review");
      assert.equal(uncertain.changes.length, 0);
    }
  });
  it("maps explicitly delimited mixed tasks without mistaking cleaning for replacing", () => {
    const [g] = plan(
      [source({ activity: "DRAIN FREON, REPLACE R.DRYER, V-BELT, VACUM, ADD OIL, GROUND TEST" })],
      master(),
    );
    assert.equal(g.activityKind, "replace");
    assert.deepEqual(
      g.changes.map((c) => c.after.komponen),
      ["RECEIVER DRIER", "V-BELT"],
    );
    const [mixed] = plan([source({ activity: "CLEAN FILTER, REPLACE THERMOSTAT" })], master());
    assert.deepEqual(
      mixed.changes.map((c) => c.after.komponen),
      ["THERMOSTAT"],
    );
    for (const activity of ["Cleaning filter", "Periodic inspection", "CHECK COMPONENT AC"]) {
      const [hm] = plan([source({ activity })], master());
      assert.equal(hm.activityKind, "hm");
      assert.equal(hm.changes[0].after.jenis, "UPDATE HM");
    }
    for (const activity of ["FILTER", "", "REPLACE FILTER, V-BELT", "INSTALL THERMOSTAT"]) {
      const [review] = plan([source({ activity })], master([ev({ hm: 990 })]));
      assert.equal(review.activityKind, "uncertain");
      assert.equal(review.status, "review");
      assert.equal(review.changes.length, 0); // even for an existing HM
    }
  });
  it("manual classification validates Master Part, keeps recognized parts and preserves existing HM", () => {
    const rows = [source({ activity: "REPLACE FILTER, V-BELT" })];
    const [review] = plan(rows, master([ev()]));
    const decide = (kind: "hm" | "replace", parts: string[], m = master([ev()])) =>
      planHistorical(rows, m, FROM, TO, TODAY, [{ key: review.key, kind, parts }])[0];
    assert.equal(decide("hm", []).status, "review");
    assert.equal(decide("replace", ["OTHER SITE PART"]).status, "review");
    const resolved = decide("replace", ["AIR FILTER"]);
    assert.equal(resolved.activityKind, "replace");
    assert.equal(resolved.status, "update");
    assert.deepEqual(
      resolved.changes.map((c) => c.after.komponen),
      ["V-BELT", "AIR FILTER"],
    );
    assert.ok(resolved.changes.every((c) => !c.before));
    const saved = resolved.changes.map((c, i) => ({ ...c.after, id: i + 2 }));
    assert.equal(decide("replace", ["AIR FILTER"], master([ev(), ...saved])).status, "match");
    assert.equal(decide("replace", ["AIR FILTER"], master([ev()], [1])).status, "review");
    const hmRows = [source({ activity: "OTHER ACTIVITY" })];
    const [unknown] = plan(hmRows, master());
    const [hm] = planHistorical(hmRows, master(), FROM, TO, TODAY, [
      { key: unknown.key, kind: "hm", parts: [] },
    ]);
    assert.equal(hm.changes[0].after.jenis, "UPDATE HM");
  });
  it("does not remove unrelated parts or app-only activities", () => {
    const g = plan(
      [source()],
      master([
        ev({ jenis: "GANTI KOMPONEN", komponen: "THERMOSTAT" }),
        ev({ id: 2, tanggal: "2026-08-05", hm: 1040 }),
      ]),
    );
    assert.equal(g[0].status, "review");
    assert.equal(g[0].changes.length, 0);
    assert.equal(g[1].status, "app-only");
  });
  it("validates only selectable groups, rejects duplicate selection and final HM conflict", () => {
    const rows = [
      source({ tanggal: "2026-08-01", hm: 1000 }),
      source({ tanggal: "2026-08-02", hm: 900 }),
    ];
    const groups = rows.flatMap((r) => plan([r], master()));
    assert.equal(
      groups.every((g) => g.status === "insert"),
      true,
    );
    assert.throws(
      () =>
        validateSelection(
          groups,
          groups.map((g) => g.key),
          [],
        ),
      /HM/,
    );
    assert.equal(
      plan(rows, master()).every((g) => g.status === "review"),
      true,
    );
    assert.throws(() => validateSelection(groups, [groups[0].key, groups[0].key], []), /Pilihan/);
    assert.equal(validateSelection(groups, [groups[0].key], []).length, 1);
  });
});

it("reconciles in a real database transaction, protects references, and rolls back together", async () => {
  const { PGlite } = await import("@electric-sql/pglite");
  const { readFileSync, readdirSync } = await import("node:fs");
  const { pendingMigrations } = await import("../../scripts/migration-plan.mjs");
  const { readReconciliation, reconciliationSignature, persistReconciliation } =
    await import("@/lib/historical-reconcile-run");
  const pg = new PGlite({ parsers: { 1082: (v: string) => v, 20: Number } });
  try {
    await pg.waitReady;
    const dir = new URL("../../migrations/", import.meta.url);
    for (const { name } of pendingMigrations(
      readdirSync(dir).filter((f) => f.endsWith(".sql")),
      [],
    )) {
      await pg.exec(readFileSync(new URL(name, dir), "utf8"));
    }
    await pg.exec(`insert into sites(kode,nama) values ('qa-recon','QA Other');
      insert into units(site_id,cn_unit,kategori,status) values (1,'QA-RECON','DUMP TRUCK','Aktif'),(2,'QA-RECON','DUMP TRUCK','Aktif');
      insert into problems(site_id,nama) values(1,'QA HISTORICAL'),(2,'QA HISTORICAL');
      insert into events(site_id,jenis,cn_unit,tanggal,hm,problem,mechanic_name,note)
      values(1,'UPDATE HM','QA-RECON','2026-08-01',990,'QA HISTORICAL','Original','Original note'),
      (2,'UPDATE HM','QA-RECON','2026-08-01',555,'QA HISTORICAL','Other','Other note');`);
    const withTx = <T>(fn: (tx: import("@/lib/db").Sql) => Promise<T>) =>
      pg.transaction(async (t) => {
        const sql = (async (strings: TemplateStringsArray, ...params: unknown[]) => {
          const query = strings.reduce((acc, part, i) => acc + (i ? `$${i}` : "") + part, "");
          return (await t.query(query, params)).rows;
        }) as import("@/lib/db").Sql;
        sql.query = async (query, params = []) => (await t.query(query, params)).rows as never;
        return fn(sql);
      });
    const data = {
      site: "maco",
      filename: "Historical-QA.xlsx",
      from: FROM,
      to: TO,
      reason: "QA reconciliation",
      rows: [
        source({ cn: "QA-RECON", problem: "QA HISTORICAL" }),
        source({
          cn: "QA-RECON",
          problem: "QA HISTORICAL",
          tanggal: "2026-08-05",
          hm: 1040,
          activity: "REPLACE FILTER",
        }),
      ],
      decisions: [
        {
          key: JSON.stringify(["QA-RECON", "2026-08-05"]),
          kind: "replace" as const,
          parts: ["V-BELT"],
        },
      ],
    };
    const preview = await withTx((tx) => readReconciliation(tx, 1, data, TODAY));
    const selected = validateSelection(
      preview.groups,
      preview.groups
        .filter((g) => g.status === "update" || g.status === "insert")
        .map((g) => g.key),
      preview.events,
    );
    assert.equal(selected.length, 2);
    assert.equal(selected[1].decision?.parts[0], "V-BELT");
    const signature = await reconciliationSignature(1, data, preview.groups);
    const getRows = () =>
      pg.query<{ site_id: number; hm: number; mechanic_name: string; note: string }>(
        "select site_id,hm,mechanic_name,note from events where cn_unit='QA-RECON' order by site_id,tanggal",
      );
    const before = (await getRows()).rows;
    await assert.rejects(
      withTx((tx) =>
        persistReconciliation(tx, 1, data, selected, async () => {
          throw new Error("audit failed");
        }),
      ),
      /audit failed/,
    );
    assert.deepEqual((await getRows()).rows, before);
    const result = await withTx((tx) =>
      persistReconciliation(tx, 1, data, selected, async (writer, entry) => {
        await writer`insert into audit_log(site_id,aksi,entitas,entitas_id,ringkasan,before,after)
        values(${entry.siteId},${entry.aksi},${entry.entitas},${entry.entitasId},${entry.ringkasan},${JSON.stringify(entry.before)}::jsonb,${JSON.stringify(entry.after)}::jsonb)`;
      }),
    );
    assert.deepEqual(result, { ok: true, updated: 1, added: 1, groups: 2 });
    const after = (await getRows()).rows;
    assert.equal(after[0].hm, 1000);
    assert.equal(after[0].mechanic_name, "Original");
    assert.equal(after[0].note, "Original note");
    assert.equal(after[1].hm, 1040);
    assert.deepEqual(after[2], before[1]);
    assert.equal(
      (
        await pg.query(
          "select * from event_mechanic_reviews r join events e on e.id=r.event_id where e.cn_unit='QA-RECON' and r.status='pending'",
        )
      ).rows.length,
      1,
    );
    assert.equal(
      (await pg.query("select * from audit_log where aksi='rekonsiliasi'")).rows.length,
      2,
    );
    const savedDecision = await pg.query<{ part: string }>(
      `select after->'decision'->'parts'->>0 as part from audit_log where aksi='rekonsiliasi' and after->'decision'->>'kind'='replace'`,
    );
    assert.equal(savedDecision.rows[0]?.part, "V-BELT");
    const afterPreview = await withTx((tx) => readReconciliation(tx, 1, data, TODAY));
    assert.notEqual(await reconciliationSignature(1, data, afterPreview.groups), signature);
    assert.equal(
      afterPreview.groups.filter((g) => g.status === "update" || g.status === "insert").length,
      0,
    );
    await pg.exec(`insert into post_service_reviews(site_id,cn_unit,replacement_event_id,evidence)
      select site_id,cn_unit,id,'{}'::jsonb from events where site_id=1 and cn_unit='QA-RECON' and jenis='GANTI KOMPONEN'`);
    const protectedPreview = await withTx((tx) =>
      readReconciliation(tx, 1, { ...data, rows: [{ ...data.rows[1], hm: 1041 }] }, TODAY),
    );
    const protectedGroup = protectedPreview.groups.find(
      (g) => g.cn === "QA-RECON" && g.tanggal === "2026-08-05",
    );
    assert.equal(protectedGroup?.status, "review");
    assert.match(protectedGroup?.warnings.join(" ") ?? "", /post-service/);
  } finally {
    await pg.close();
  }
});
