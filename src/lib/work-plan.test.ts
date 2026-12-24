import { test } from "node:test";
import assert from "node:assert/strict";
import { serviceWindow, forecastDays, serviceFlags } from "./work-plan";
import type { EventRec, PartRow } from "./engine";

test("uses last PS before target and excludes visits already passed", () => {
  for (const [hm, tier] of [[2250, 1], [2500, 2], [3000, 3], [4000, 4]]) {
    assert.deepEqual(serviceWindow(hm + 12, hm - 1), { hm, tier });
  }
  assert.equal(serviceWindow(4180, 4050), null);
  assert.equal(serviceWindow(null, 1), null);
});
test("calendar separates past plans, today and next year", () => {
  assert.equal(forecastDays("2026-12-31", "2027-01-01"), 1);
  assert.equal(forecastDays("2026-12-31", "2026-12-31"), 0);
  assert.equal(forecastDays("2026-12-31", "2026-12-30"), -1);
  assert.ok(Number.isNaN(forecastDays("2026-12-31", null)));
});
test("repeated BD is a flag on 30 days of records, excluding scheduled work", () => {
  const events = ["BUS", "AC panas", "BD GOH", "BD PS 250", "midlife BD", "BD"].map(
    (problem, i) => ({ jenis:"GANTI KOMPONEN", cn:"A", tanggal:i === 5 ? "2026-11-24":"2026-12-24", problem } as EventRec)
  );
  const history = [79, 80, null].map(lifetimeRiwayat => ({aktif:false, spoHm:100, lifetimeRiwayat} as PartRow));
  const flags = serviceFlags(history, events, "2026-12-24");
  assert.deepEqual(flags.repeated, [["A",2]]);
  assert.equal(flags.early.length, 1);
});
