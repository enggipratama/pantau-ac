import * as React from "react";
import * as RechartsPrimitive from "recharts";
import { cn } from "@/lib/cn";

/**
 * shadcn/ui chart pattern on Recharts: ChartContainer (config -> --color-<key> CSS vars, sized box,
 * shared axis/grid styling), ChartTooltip + ChartTooltipContent, ChartLegend + ChartLegendContent.
 * Legend text is always text-muted (--color-muted #586978, AA); only the swatch carries the series colour.
 */
export type ChartConfig = Record<string, { label?: React.ReactNode; color?: string; icon?: React.ComponentType }>;

const ChartContext = React.createContext<{ config: ChartConfig } | null>(null);

function useChart() {
  const context = React.useContext(ChartContext);
  if (!context) throw new Error("useChart must be used within a <ChartContainer />");
  return context;
}

export function ChartContainer({
  id,
  className,
  children,
  config,
  style,
  touchTooltip = true,
  ...props
}: React.ComponentProps<"div"> & { config: ChartConfig; touchTooltip?: boolean; children: React.ComponentProps<typeof RechartsPrimitive.ResponsiveContainer>["children"] }) {
  const [chartReady, setChartReady] = React.useState(false);
  const [selection, setSelection] = React.useState<{label: string; payload: TipItem[]} | null>(null);
  const root = React.useRef<HTMLDivElement>(null);
  const start = React.useRef<{x:number;y:number}|null>(null);
  const chart = children as React.ReactElement<{data?: Record<string, unknown>[]; layout?: string}>;
  React.useEffect(() => {
    const close = (e: PointerEvent) => { if (e.target instanceof Node && !root.current?.contains(e.target)) setSelection(null); };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);
  const select = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!touchTooltip || e.pointerType === "mouse") return;
    const origin = start.current;
    start.current = null;
    if (!origin || Math.hypot(e.clientX-origin.x,e.clientY-origin.y)>12) return;
    const rows = chart.props.data;
    if (!rows?.length || !root.current) return;
    const axis = chart.props.layout === "vertical" ? ".recharts-yAxis" : ".recharts-xAxis";
    const ticks = Array.from(root.current.querySelectorAll(axis + " .recharts-cartesian-axis-tick"));
    const horizontal = chart.props.layout !== "vertical";
    const position = horizontal ? e.clientX : e.clientY;
    const tick = ticks.reduce<Element | null>((best, node) => {
      const distance = (el: Element) => { const r=el.getBoundingClientRect(); return Math.abs(position-(horizontal ? r.x+r.width/2 : r.y+r.height/2)); };
      return !best || distance(node)<distance(best) ? node : best;
    }, null);
    const surface = root.current.querySelector(".recharts-surface");
    if (!surface || !(e.target instanceof Node) || !surface.contains(e.target)) return;
    const label = tick?.textContent ?? "";
    const rect = surface.getBoundingClientRect();
    const index = Math.max(0,Math.min(rows.length-1,Math.floor((horizontal ? (e.clientX-rect.left)/rect.width : (e.clientY-rect.top)/rect.height)*rows.length)));
    const row = rows.find(r => [r.label,r.short,r.name,r.month].some(v=>v != null && String(v)===label)) ?? rows[index];
    if (!row) return;
    const payload = Object.keys(config).flatMap(key => typeof row[key]==="number" ? [{dataKey:key,value:row[key] as number,payload:row}] : []);
    if (payload.length) setSelection({label:String(row.label ?? row.name ?? row.short ?? label),payload});
  };
  const uniqueId = React.useId();
  const chartId = `chart-${id || uniqueId.replace(/:/g, "")}`;
  const vars = Object.fromEntries(Object.entries(config).flatMap(([key, item]) => (item.color ? [[`--color-${key}`, item.color]] : []))) as React.CSSProperties;
  return (
    <ChartContext.Provider value={{ config }}>
      <div
        ref={root}
        data-slot="chart"
        data-chart={chartId}
        style={{ ...vars, ...style }}
        className={cn(
          "relative flex w-full justify-center text-xs",
          "[&_.recharts-cartesian-axis-tick_text]:fill-muted [&_.recharts-cartesian-grid_line]:stroke-line [&_.recharts-reference-line_line]:stroke-danger",
          "[&_.recharts-layer]:outline-none [&_.recharts-surface]:outline-none [&_.recharts-sector]:outline-none",
          className,
        )}
        {...props}
        onPointerDown={e => { props.onPointerDown?.(e); start.current={x:e.clientX,y:e.clientY}; }}
        onPointerUp={e => { props.onPointerUp?.(e); select(e); }}
        onPointerCancel={e => { props.onPointerCancel?.(e); start.current=null; }}
      >
        <RechartsPrimitive.ResponsiveContainer width="100%" height="100%" onResize={(width, height) => setChartReady(width > 0 && height > 0)}>
          {children}
        </RechartsPrimitive.ResponsiveContainer>
        {!chartReady ? <div role="status" className="pointer-events-none absolute inset-0 grid place-items-center rounded-lg bg-soft/40 text-xs text-muted">Memuat grafik…</div> : null}
        {touchTooltip && selection && <div className="absolute left-1/2 top-2 z-30 max-w-full -translate-x-1/2"><button type="button" aria-label="Tutup detail grafik" className="absolute -right-2 -top-2 flex size-9 items-center justify-center rounded-lg border border-line bg-card text-base leading-none text-muted shadow-lg hover:bg-soft hover:text-ink" onClick={()=>setSelection(null)}>×</button><ChartTooltipContent active label={selection.label} payload={selection.payload} hideZero={false}/></div>}
      </div>
    </ChartContext.Provider>
  );
}

/** Keep chart popovers inside the plot and the phone viewport even for long part lists. */
export function ChartTooltip(props: React.ComponentProps<typeof RechartsPrimitive.Tooltip>) {
  return <RechartsPrimitive.Tooltip
    trigger="hover"
    {...props}
    allowEscapeViewBox={{ x: false, y: false }}
    wrapperStyle={{ maxWidth: "min(17rem, calc(100vw - 3.5rem))", pointerEvents: "none", ...props.wrapperStyle }}
  />;
}

type TipItem = { name?: string | number; value?: number | string; dataKey?: string | number; color?: string; payload?: Record<string, unknown> };

export function ChartTooltipContent({
  active,
  payload,
  label,
  hideZero = true,
  labelFormatter,
  valueFormatter = (value) => (typeof value === "number" ? value.toLocaleString("id-ID") : String(value ?? "")),
  extra,
}: {
  active?: boolean;
  payload?: TipItem[];
  label?: string | number;
  hideZero?: boolean;
  labelFormatter?: (label: string | number | undefined, payload: TipItem[]) => React.ReactNode;
  valueFormatter?: (value: number | string | undefined, item: TipItem) => React.ReactNode;
  extra?: (payload: TipItem[]) => React.ReactNode;
}) {
  const { config } = useChart();
  if (!active || !payload?.length) return null;
  const rows = hideZero ? payload.filter((row) => row.value !== 0 && row.value !== "0") : payload;
  if (!rows.length) return null;
  const heading = labelFormatter ? labelFormatter(label, payload) : label;
  return (
    <div className="w-[min(17rem,calc(100vw-3.5rem))] min-w-0 max-w-full overflow-hidden rounded-2xl border border-line bg-card px-2.5 py-2 text-xs leading-relaxed text-ink shadow-lg [overflow-wrap:anywhere]">
      {heading != null && heading !== "" ? <p className="mb-1 min-w-0 break-words font-semibold">{heading}</p> : null}
      <ul className="space-y-0.5">
        {rows.map((row) => {
          const key = String(row.dataKey ?? row.name);
          const item = config[key];
          const Icon = item?.icon;
          return (
            <li key={key} className="flex min-w-0 items-start justify-between gap-2">
              <span className="inline-flex min-w-0 items-start gap-1.5 break-words text-muted">
                {Icon ? <Icon /> : <span className="h-2.5 w-2.5 shrink-0 rounded-sm border border-ink/30" style={{ background: item?.color ?? row.color ?? "var(--color-steel)" }} aria-hidden="true" />}
                {item?.label ?? row.name}
              </span>
              <span className="shrink-0 whitespace-nowrap font-medium tabular-nums">{valueFormatter(row.value, row)}</span>
            </li>
          );
        })}
      </ul>
      {extra ? extra(payload) : null}
    </div>
  );
}

export const ChartLegend = RechartsPrimitive.Legend;

type LegendItem = { value?: string; dataKey?: string | number; color?: string; type?: string };

export function ChartLegendContent({ payload, reverse = false, className }: { payload?: LegendItem[]; reverse?: boolean; className?: string }) {
  const { config } = useChart();
  if (!payload?.length) return null;
  const items = reverse ? [...payload].reverse() : payload;
  return (
    <ul className={cn("flex flex-wrap justify-center gap-x-3 gap-y-1 pt-1 text-xs leading-snug text-muted", className)}>
      {items.map((entry) => {
        const key = String(entry.dataKey ?? entry.value);
        const item = config[key];
        const Icon = item?.icon;
        return (
          <li key={key} className="inline-flex items-center gap-1.5">
            {Icon ? (
              <Icon />
            ) : entry.type === "line" ? (
              <span className="h-0.5 w-4 shrink-0 bg-ink" aria-hidden="true" />
            ) : (
              <span className="h-3 w-3 shrink-0 rounded-sm border border-ink/40" style={{ background: item?.color ?? entry.color }} aria-hidden="true" />
            )}
            {item?.label ?? entry.value}
          </li>
        );
      })}
    </ul>
  );
}
