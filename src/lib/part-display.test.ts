import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildReport } from "@/lib/engine";
import { applyWorstCase, avgCheck, cardNumbers, displaySisaHm, hmFigure, signedDays, signedHm, STATUS_USES_WORST_CASE } from "@/lib/part-display";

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
    assert.equal(displaySisaHm(p, today), hmFigure(p, today)?.sisaHm);
    assert.equal(displaySisaHm(p, today), n.sisaHm);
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

describe("Primary HM figure (display only)", () => {
  it("worst-case status flag is OFF and leaves the Excel v6 report untouched", () => {
    assert.equal(STATUS_USES_WORST_CASE, false);
    const same = applyWorstCase(report, new Map(), today);
    assert.equal(same, report);
    assert.deepEqual([report.kpis.aman, report.kpis.prepare, report.kpis.urgent, report.kpis.cekHm, report.kpis.overdue], [214, 49, 47, 5, 3]);
  });
  it("stale reading (> 7 days) shows the estimate; recent reading shows the actual", () => {
    const stale = { ...part("DT030-0159", "AIR FILTER") };
    const f = hmFigure(stale, today)!;
    assert.equal(f.kind, "estimasi");
    assert.equal(f.used, Math.round(stale.aktual! + stale.avg! * f.days));
    const fresh = hmFigure({ ...stale, tglDasar: "2026-11-12" }, today)!;
    assert.equal(fresh.kind, "aktual");
    assert.equal(fresh.used, stale.aktual);
  });
  it("avg check flags a stretch that is off by more than 25%", () => {
    const ev = [
      { cn: "X", tanggal: "2026-01-01", hm: 1000 },
      { cn: "X", tanggal: "2026-01-11", hm: 1100 },
    ];
    assert.equal(avgCheck(ev, "X", 10)?.suspect, false);
    assert.equal(avgCheck(ev, "X", 12)?.suspect, false); // 17% off: within 25%
    assert.equal(avgCheck(ev, "X", 14)?.suspect, true); // 29% off
    assert.equal(avgCheck(ev.slice(0, 1), "X", 10), null);
  });
});
