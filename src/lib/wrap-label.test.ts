import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { percentOfTarget, targetPercent, wrapLabel } from "@/lib/wrap-label";

describe("wrapLabel", () => {
  it("keeps short labels on one line", () => assert.deepEqual(wrapLabel("V-BELT", 20), ["V-BELT"]));
  it("wraps at spaces without ellipsis", () => {
    const lines = wrapLabel("EVAPORATOR (ROTABLE)", 14);
    assert.deepEqual(lines, ["EVAPORATOR", "(ROTABLE)"]);
    assert.equal(lines.join(" "), "EVAPORATOR (ROTABLE)");
  });
  it("never loses characters", () => {
    for (const text of ["HOSE / PIPING DISCHARGE", "SWITCH CONTROL BLOWER", "SUPERLONGWORDWITHOUTSPACES", "A/B/C/D/E/F/G/H"]) {
      const lines = wrapLabel(text, 8);
      assert.ok(lines.every((line) => line.length <= 8), text);
      assert.equal(lines.join("").replace(/\s/g, ""), text.replace(/\s/g, ""));
      assert.ok(!lines.join("").includes("…"));
    }
  });
});

describe("percentOfTarget", () => {
  it("rounds to whole percent", () => assert.equal(percentOfTarget(4560, 12000), 38));
  it("null when no value or target", () => {
    assert.equal(percentOfTarget(null, 12000), null);
    assert.equal(percentOfTarget(100, 0), null);
  });
  it("can exceed 100", () => assert.equal(percentOfTarget(2500, 2000), 125));
});


describe("targetPercent", () => {
  it("compares lifetime to each part target, not a common HM scale", () => {
    assert.equal(targetPercent(273, 1000), 27.3);
    assert.equal(targetPercent(475, 2000), 23.75);
    assert.equal(targetPercent(585, 8000), 7.3125);
    assert.equal(targetPercent(128, 1000), 12.8);
    assert.equal(targetPercent(250, 1000), targetPercent(1500, 6000));
  });
  it("preserves zero and over-target percentages", () => {
    assert.equal(targetPercent(0, 2000), 0);
    assert.equal(targetPercent(2000, 2000), 100);
    assert.equal(targetPercent(2500, 2000), 125);
  });
  it("rejects missing or invalid readings and targets", () => {
    assert.equal(targetPercent(null, 1000), null);
    assert.equal(targetPercent(-1, 1000), null);
    assert.equal(targetPercent(NaN, 1000), null);
    assert.equal(targetPercent(100, -1), null);
    assert.equal(targetPercent(100, Infinity), null);
    assert.equal(targetPercent(100, 0), null);
  });
});
