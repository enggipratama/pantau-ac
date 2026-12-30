import { useEffect, useRef, type CSSProperties } from "react";
import Chart from "chart.js/auto";
import { color as chartColor } from "chart.js/helpers";
import type { ChartDataset, ChartOptions, Plugin } from "chart.js";
import { chartNumber, chartValueLabel } from "@/lib/adaptive-chart-labels";
import { wrapAxis, wrapLabel } from "@/lib/wrap-label";

type PlotType = "bar" | "line";
export type ChartSeries = {
  label: string;
  values: readonly (number | null)[];
  color: string;
  opacities?: readonly number[];
  striped?: boolean;
  type?: PlotType;
  dashed?: boolean;
  pointRadius?: number;
};
type ChartProps = {
  label: string;
  labels: readonly string[];
  fullLabels?: readonly string[];
  series: readonly ChartSeries[];
  totals?: readonly number[];
  unit: string;
  horizontal?: boolean;
  stacked?: boolean;
  mono?: boolean;
  maxBar?: number;
  max?: number;
  min?: number;
  grid?: boolean;
  className?: string;
  style?: CSSProperties;
  onPick: (index: number) => void;
  markPeriods?: readonly ("" | "current" | "future")[];
  wrapDates?: boolean;
  valueFormat?: (value: number) => string;
};

/** Shared Chart.js canvas. Input values are never rounded, capped or inflated for display. */
export function AnalyticsChart({
  label, labels, fullLabels, series, totals, unit, horizontal = false, stacked = false,
  mono = false, maxBar = 40, max, min = 0, grid = false, className = "", style,
  onPick, markPeriods, wrapDates = false, valueFormat = chartNumber,
}: ChartProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const node = canvas.current;
    if (!node) return;
    // Canvas does not resolve CSS variables and Chart.js's color parser does not
    // accept every modern CSS color (including color-mix). Resolve the inherited
    // app tokens, then normalize through a 1px canvas to a plain RGBA value.
    const computed = getComputedStyle(node);
    const sample = document.createElement("canvas");
    sample.width = sample.height = 1;
    const sampleCtx = sample.getContext("2d");
    const colorCache = new Map<string, string>();
    const color = (value: string) => {
      const cached = colorCache.get(value);
      if (cached) return cached;
      let resolved = value;
      for (let i = 0; i < 5 && resolved.includes("var("); i++) {
        resolved = resolved.replace(/var\((--[^)]+)\)/g, (_, key: string) => computed.getPropertyValue(key).trim() || "#586978");
      }
      if (!sampleCtx) return "#586978";
      sampleCtx.clearRect(0, 0, 1, 1);
      sampleCtx.fillStyle = "#586978";
      sampleCtx.fillStyle = resolved;
      sampleCtx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = sampleCtx.getImageData(0, 0, 1, 1).data;
      const rgba = `rgba(${r},${g},${b},${a / 255})`;
      colorCache.set(value, rgba);
      return rgba;
    };
    const muted = color("var(--color-muted)");
    const ink = color("var(--color-ink)");
    const card = color("var(--color-card)");
    const line = color("var(--color-line)");
    const font = getComputedStyle(node).fontFamily || "sans-serif";
    const pattern = (value: string) => {
      const tile = document.createElement("canvas");
      tile.width = tile.height = 6;
      const ctx = tile.getContext("2d");
      if (!ctx) return value;
      ctx.fillStyle = value;
      ctx.fillRect(0, 0, 6, 6);
      ctx.strokeStyle = "rgba(255,255,255,.42)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-1, 1); ctx.lineTo(1, -1);
      ctx.moveTo(0, 6); ctx.lineTo(6, 0);
      ctx.moveTo(5, 7); ctx.lineTo(7, 5);
      ctx.stroke();
      return node.getContext("2d")?.createPattern(tile, "repeat") ?? value;
    };
    const datasets: ChartDataset<PlotType, (number | null)[]>[] = series.map(s => {
      const fill = color(s.color);
      if (s.type === "line") return {
        type: "line", label: s.label, data: [...s.values], borderColor: fill,
        backgroundColor: fill, borderWidth: 2, borderDash: s.dashed ? [4, 4] : [],
        pointRadius: s.pointRadius ?? 2.5, pointHitRadius: 10, pointHoverRadius: 4,
        tension: 0, spanGaps: false, order: 0,
      };
      return {
        type: "bar", label: s.label, data: [...s.values],
        backgroundColor: s.striped ? pattern(fill) : s.opacities?.map(opacity => chartColor(fill).alpha(opacity).rgbString()) ?? fill,
        borderColor: fill, borderWidth: 0, // No stroke that could erase a small but valid stacked segment.
        borderRadius: stacked ? 0 : 4, borderSkipped: false,
        maxBarThickness: maxBar, order: 1,
        ...(stacked ? { stack: "total" } : {}),
      };
    });
    const onlyLine = series.every(s => s.type === "line");
    const values = totals ?? series[0]?.values ?? [];
    const formatted = (v: number) => valueFormat(v) + (unit ? " " + unit : "");
    const visibleValue = (v: number) => chartValueLabel(v, unit, valueFormat);
    // Reserve room for the longest localized value and unit before Chart.js lays out
    // the plot. Never move a label back onto the bar to make it fit.
    const measureCtx = node.getContext("2d");
    let horizontalPadding = 24;
    if (horizontal && measureCtx) {
      measureCtx.save();
      measureCtx.font = "11px " + font;
      horizontalPadding = Math.ceil(Math.max(12, ...values.flatMap(v => v != null && Number.isFinite(v) ? [measureCtx.measureText(visibleValue(v)).width] : []))) + 12;
      measureCtx.restore();
    }
    // Keep exact labels on compact ranks; on dense time series show a non-overlapping
    // subset of labels, with every value still exposed via tooltip and detail list.
    const labelPlugin: Plugin<PlotType> = {
      id: "pantauValues",
      afterDatasetsDraw(chart) {
        const { ctx, chartArea, scales } = chart;
        const category = horizontal ? scales.y : scales.x;
        const numeric = horizontal ? scales.x : scales.y;
        if (!category || !numeric || !chartArea) return;
        ctx.save();
        ctx.font = "11px " + font;
        ctx.fillStyle = muted;
        ctx.textBaseline = horizontal ? "middle" : "bottom";
        ctx.textAlign = horizontal ? "left" : "center";
        const candidates = values.flatMap((value, i) => {
          if (value == null || !Number.isFinite(value) || (!onlyLine && value <= 0)) return [];
          // Keep the unit visible without repeating the full metric name.
          const text = visibleValue(value);
          const width = ctx.measureText(text).width;
          const pos = category.getPixelForValue(i);
          const measured = numeric.getPixelForValue(value);
          const x = horizontal ? measured + 5 :
            Math.max(width / 2 + 2, Math.min(chart.width - width / 2 - 2, pos));
          if (horizontal && x + width > chart.width - 2) return [];
          const y = horizontal ? pos : Math.max(13, measured - 5);
          return [{text, x, y, width, value}];
        });
        // Prioritize high values, then fit all remaining labels whose rectangles
        // do not overlap. Even adjacent bars can be labeled at different heights.
        const accepted: {left:number; right:number; top:number; bottom:number}[] = [];
        for (const item of horizontal ? candidates : [...candidates].sort((a,b)=>b.value-a.value)) {
          const left = horizontal ? item.x : item.x-item.width/2;
          const box = {left:left-2,right:left+item.width+2,top:item.y-(horizontal?7:13),bottom:item.y+(horizontal?7:1)};
          if (accepted.some(b=>b.left<box.right&&b.right>box.left&&b.top<box.bottom&&b.bottom>box.top)) continue;
          ctx.strokeStyle = card; ctx.lineWidth = 2.5; ctx.lineJoin = "round";
          ctx.strokeText(item.text,item.x,item.y);
          ctx.fillText(item.text,item.x,item.y);
          accepted.push(box);
        }
        ctx.restore();
      },
    };
    const categoryTicks = {
      color: ink, font: { size: horizontal || node.clientWidth < 640 ? 10 : 12, family: mono ? "monospace" : font },
      maxRotation: 0, minRotation: 0,
      autoSkip: !horizontal, padding: 4,
      callback: (_value: string | number, index: number, ticks: { value: number }[]) => {
        const i = ticks[index]?.value ?? index;
        const name = labels[i] ?? "";
        if (horizontal) return wrapLabel(name, wrapAxis(node.clientWidth, [...labels], mono).maxChars);
        if (markPeriods?.[i]) return [name, markPeriods[i] === "current" ? "●" : "○"];
        if (wrapDates) return wrapLabel(name, node.clientWidth < 500 ? 10 : 16);
        return name;
      },
    };
    const numberTicks = {
      color: muted, font: { size: 10 }, maxTicksLimit: 5, precision: 0,
      callback: (v: string | number) => valueFormat(Number(v)),
    };
    const axisLine = { display: false };
    const categoryScale = { type: "category" as const, stacked, ticks: categoryTicks, border: axisLine, grid: { display: false }, offset: !onlyLine };
    const numericScale = { type: "linear" as const, stacked, min, max, ticks: numberTicks, border: axisLine, grid: { display: grid, color: line, drawTicks: false }, ...(max == null ? { grace: "10%" } : {}) };
    const options: ChartOptions<PlotType> = {
      responsive: true, maintainAspectRatio: false, animation: false, indexAxis: horizontal ? "y" : "x",
      locale: "id-ID",
      events: ["mousemove", "mouseout", "click"],
      layout: { padding: { top: horizontal ? 4 : 22, right: horizontal ? horizontalPadding : onlyLine ? 32 : 8, bottom: 2, left: onlyLine ? 18 : 2 } },
      interaction: { mode: "nearest", intersect: true },
      onHover: (_, active) => { node.style.cursor = active.length ? "pointer" : "default"; },
      onClick: (_, active) => { const item = active[0]; if (item && item.index < labels.length) onPick(item.index); },
      scales: horizontal ? { x: numericScale, y: categoryScale } : { x: categoryScale, y: numericScale },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: card, titleColor: ink, bodyColor: ink, borderColor: line, borderWidth: 1,
          callbacks: {
            title: items => fullLabels?.[items[0]?.dataIndex] ?? labels[items[0]?.dataIndex] ?? "",
            label: item => item.raw == null ? "" : item.dataset.label + ": " + formatted(Number(item.raw)),
          },
        },
      },
    };
    const chart = new Chart<PlotType, (number | null)[]>(node, { type: onlyLine ? "line" : "bar", data: { labels: [...labels], datasets }, options, plugins: [labelPlugin] });
    return () => chart.destroy();
  }, [labels, fullLabels, series, totals, unit, horizontal, stacked, mono, maxBar, max, min, grid, onPick, markPeriods, wrapDates, valueFormat]);
  return <div data-slot="chart" className={`relative min-w-0 w-full max-w-full touch-pan-y ${className}`} style={style}>
    <canvas ref={canvas} role="img" aria-label={label} className="max-w-full touch-pan-y">{label}. Buka Rincian grafik untuk daftar angka.</canvas>
  </div>;
}
