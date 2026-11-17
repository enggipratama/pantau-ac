import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildReport } from "@/lib/engine";
import { cardNumbers, signedDays, signedHm } from "@/lib/part-display";

const v6 = JSON.parse(readFileSync(new URL("./fixtures/excel-v6.json", import.meta.url), "utf8"));
const today = "2026-11-17";
const report = buildReport({ today, units: v6.units, components: v6.components, categories: v6.categories, events: v6.events });
const part = (cn: string, komponen: string) => report.parts.find((p) => p.cn === cn && p.komponen === komponen && p.aktif)!;

describe("Daftar card numbers", () => {
  it("DT030-0159 AIR FILTER: stale HM shows estimated wear and overdue days, not 0", () => {
    const p = part("DT030-0159", "AIR FILTER");
    assert.equal(p.aktual, 0); // engine keeps Excel's value
    const n = cardNumbers(p, today);
    assert.equal(n.estimated, true);
    assert.equal(n.used, p.estimasi);
    assert.ok((n.percent ?? 0) > 100);
    assert.ok((n.sisaHm ?? 0) < 0);
    assert.equal(n.sisaHari, -10);
    assert.equal(signedDays(n.sisaHari), "−10 hari");
  });
  it("measured HM keeps the actual wear", () => {
    const p = report.parts.find((x) => x.aktif && x.hmTerakhir != null && x.hmGanti != null && x.hmTerakhir > x.hmGanti && x.spoHm)!;
    const n = cardNumbers(p, today);
    assert.equal(n.estimated, false);
    assert.equal(n.used, p.aktual);
  });
  it("formats signs", () => {
    assert.equal(signedDays(14), "14 hari");
    assert.equal(signedDays(null), "-");
    assert.equal(signedHm(-140), "−140");
    assert.equal(signedHm(1000), "1.000");
  });
});
