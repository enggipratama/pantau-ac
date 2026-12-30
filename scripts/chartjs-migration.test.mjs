import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

const source = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("analytic charts use the shared Chart.js canvas only", () => {
  const pkg = JSON.parse(source("package.json"));
  assert.ok(pkg.dependencies["chart.js"]);
  assert.equal(pkg.dependencies.recharts, undefined);
  for (const path of ["src/components/excel-charts.tsx", "src/routes/_app/index.tsx", "src/routes/_app/tren.tsx", "src/routes/_app/kebutuhan-part.tsx", "src/routes/_app/unit.$cn.tsx"]) {
    const code = source(path);
    assert.match(code, /<AnalyticsChart/);
    assert.doesNotMatch(code, /from "recharts"/);
    assert.match(code, /ChartDetailList/);
  }
});

test("chart values and click indexes remain unmodified", () => {
  const chart = source("src/components/ui/chart.tsx");
  assert.match(chart, /data: \[\.\.\.s.values\]/);
  assert.match(chart, /onPick\(item.index\)/);
  assert.match(chart, /spanGaps: false/);
  assert.doesNotMatch(chart, /minBarLength/);
  assert.match(chart, /chart.destroy\(\)/);
  assert.match(chart, /aria-label=\{label\}/);
  assert.match(chart, /maintainAspectRatio: false/);
});


test("canvas labels retain one-word units and horizontal bars reserve label space", () => {
  const chart = source("src/components/ui/chart.tsx");
  assert.match(chart, /chartValueLabel\(v, unit, valueFormat\)/);
  assert.match(chart, /const text = visibleValue\(value\);/);
  assert.match(chart, /measureCtx.measureText\(visibleValue\(v\)\).width/);
  assert.match(chart, /right: horizontal \? horizontalPadding/);
  assert.match(chart, /const x = horizontal \? measured \+ 5/);
  assert.match(chart, /formatted\(Number\(item.raw\)\)/);
  const rank = source("src/components/excel-charts.tsx").split("const LIFE_SERIES")[0];
  assert.doesNotMatch(rank, /Tertinggi|Skala 0–/);
  assert.match(rank, /Total \{total.toLocaleString\("id-ID"\)\} \{unit\}/);
});

test("visible values use a single accurate unit", async () => {
  const {chartValueLabel} = await import("../src/lib/adaptive-chart-labels.ts");
  assert.equal(chartValueLabel(559, "catatan pekerjaan"), "559 catatan");
  assert.equal(chartValueLabel(171, "catatan ganti"), "171 catatan");
  assert.equal(chartValueLabel(66, "catatan HM"), "66 catatan");
  assert.equal(chartValueLabel(100, "part terpasang"), "100 part");
  assert.equal(chartValueLabel(12750, "HM"), "12.750 HM");
  assert.equal(chartValueLabel(7, "unit"), "7 unit");
});
