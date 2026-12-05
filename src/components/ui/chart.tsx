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
  ...props
}: React.ComponentProps<"div"> & { config: ChartConfig; children: React.ComponentProps<typeof RechartsPrimitive.ResponsiveContainer>["children"] }) {
  const uniqueId = React.useId();
  const chartId = `chart-${id || uniqueId.replace(/:/g, "")}`;
  const vars = Object.fromEntries(Object.entries(config).flatMap(([key, item]) => (item.color ? [[`--color-${key}`, item.color]] : []))) as React.CSSProperties;
  return (
    <ChartContext.Provider value={{ config }}>
      <div
        data-slot="chart"
        data-chart={chartId}
        style={{ ...vars, ...style }}
        className={cn(
          "flex w-full justify-center text-xs",
          "[&_.recharts-cartesian-axis-tick_text]:fill-muted [&_.recharts-cartesian-grid_line]:stroke-line [&_.recharts-reference-line_line]:stroke-danger",
          "[&_.recharts-layer]:outline-none [&_.recharts-surface]:outline-none [&_.recharts-sector]:outline-none",
          className,
        )}
        {...props}
        onTouchEnd={(event) => {
          props.onTouchEnd?.(event);
          const target = event.target;
          if (!(target instanceof Element)) return;
          const point = event.changedTouches[0];
          if (!point) return;
          // Recharts v2 item tooltips use mouse-enter handlers; touch click alone
          // does not reliably activate a stacked rectangle on Safari.
          const hit = target.closest(".recharts-bar-rectangle, .recharts-dot, .recharts-active-dot") ?? target;
          const init = { bubbles: true, clientX: point.clientX, clientY: point.clientY, relatedTarget: null };
          hit.dispatchEvent(new MouseEvent("mouseover", init));
          hit.dispatchEvent(new MouseEvent("mousemove", init));
        }}
      >
        <RechartsPrimitive.ResponsiveContainer width="100%" height="100%">
          {children}
        </RechartsPrimitive.ResponsiveContainer>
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
  const heading = labelFormatter ? labelFormatter(label, payload) : label ?? payload[0]?.payload?.label ?? payload[0]?.payload?.name;
  return (
    <div className="w-[min(17rem,calc(100vw-3.5rem))] min-w-0 max-w-full overflow-hidden rounded-lg border border-line bg-card px-3 py-2 text-xs leading-relaxed text-ink shadow-md [overflow-wrap:anywhere]">
      {heading != null && heading !== "" ? <p className="mb-1 min-w-0 break-words font-medium">{String(heading)}</p> : null}
      <ul className="space-y-0.5">
        {rows.map((row) => {
          const key = String(row.dataKey ?? row.name);
          const item = config[key];
          return (
            <li key={key} className="flex min-w-0 items-start justify-between gap-2">
              <span className="inline-flex min-w-0 items-start gap-1.5 break-words text-muted">
                <span className="h-2.5 w-2.5 shrink-0 rounded-sm border border-ink/30" style={{ background: item?.color ?? row.color }} aria-hidden="true" />
                {item?.label ?? row.name}
              </span>
              <span className="shrink-0 whitespace-nowrap tabular-nums">{valueFormatter(row.value, row)}</span>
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
    <ul className={cn("flex flex-wrap justify-start gap-x-4 gap-y-1 pt-2 text-xs text-muted", className)}>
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
