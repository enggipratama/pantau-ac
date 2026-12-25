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
