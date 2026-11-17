import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { percentOfTarget, wrapLabel } from "@/lib/wrap-label";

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
