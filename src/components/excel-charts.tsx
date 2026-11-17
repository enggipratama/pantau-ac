import { Link } from "@tanstack/react-router";
import { Bar, BarChart, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { FitBox } from "@/components/fit-chart";
import { ChartTip, Panel } from "@/components/viz";
import { formatDate, formatHm } from "@/lib/format";
import type { LifetimeRow, Ranked } from "@/lib/analytics";
import type { EventRec } from "@/lib/engine";

/** Horizontal bars for a ranked list (Excel DASHBOARD "Top 10" charts). */
export function RankBars({ rows, name, empty, mono = false }: { rows: Ranked[]; name: string; empty: string; mono?: boolean }) {
  if (rows.length === 0) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <FitBox>
      {(width) => {
        const narrow = width < 520;
        const cut = narrow ? 13 : 22;
        return (
          <div style={{ height: Math.max(180, rows.length * 30 + 16) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart layout="vertical" data={rows} margin={{ top: 4, right: 12, left: 4, bottom: 0 }}>
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: "var(--color-muted)" }} axisLine={false} tickLine={false} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={narrow ? 104 : 168}
                  tick={{ fontSize: 11, fill: "var(--color-ink)", fontFamily: mono ? "var(--font-mono)" : undefined }}
                  tickFormatter={(value: string) => (value.length > cut ? `${value.slice(0, cut - 1)}…` : value)}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<ChartTip />} cursor={{ fill: "var(--color-soft)" }} />
                <Bar dataKey="n" name={name} fill="var(--color-steel)" radius={[0, 3, 3, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        );
      }}
    </FitBox>
  );
}

/** Excel DASHBOARD "Lifetime vs SPO per Komponen (HM)". */
export function LifetimeBars({ rows }: { rows: LifetimeRow[] }) {
  if (rows.length === 0) return <p className="text-sm text-muted">Belum ada komponen di data master.</p>;
  const data = rows.map((row) => ({ name: row.komponen, spo: row.spo, riwayat: row.riwayat ?? 0, aktual: row.aktual ?? 0 }));
  return (
    <FitBox>
      {(width) => {
        const narrow = width < 520;
        const cut = narrow ? 18 : 22;
        return (
          <div style={{ height: Math.max(260, rows.length * 44 + 40) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart layout="vertical" data={data} margin={{ top: 4, right: 12, left: 4, bottom: 0 }} barCategoryGap={6}>
                <XAxis type="number" tick={{ fontSize: 11, fill: "var(--color-muted)" }} axisLine={false} tickLine={false} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={narrow ? 128 : 168}
                  tick={{ fontSize: 11, fill: "var(--color-ink)" }}
                  tickFormatter={(value: string) => (value.length > cut ? `${value.slice(0, cut - 1)}…` : value)}
                  axisLine={false}
                  tickLine={false}
                  interval={0}
                />
                <Tooltip content={<ChartTip />} cursor={{ fill: "var(--color-soft)" }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="spo" name="Target SPO" fill="var(--color-line)" stroke="var(--color-muted)" strokeWidth={0.5} isAnimationActive={false} />
                <Bar dataKey="riwayat" name="Rata-rata umur riwayat" fill="var(--color-prepare)" isAnimationActive={false} />
                <Bar dataKey="aktual" name="Rata-rata umur terpasang" fill="var(--color-steel)" isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        );
      }}
    </FitBox>
  );
}

/** Excel HOME "5 INPUT TERAKHIR": the newest rows by entry order. */
export function RecentInputs({ events, checks }: { events: EventRec[]; checks: Map<number, string> }) {
  const rows = [...events].sort((a, b) => b.id - a.id).slice(0, 5);
  return (
    <Panel title="5 catatan terakhir" note="Urut dari yang paling baru dicatat.">
      {rows.length === 0 ? (
        <p className="text-sm text-muted">Belum ada catatan.</p>
      ) : (
        <ul className="-mx-1">
          {rows.map((row) => {
            const cek = checks.get(row.id) ?? "OK";
            return (
              <li key={row.id} className="border-b border-line last:border-b-0">
                <Link to="/unit/$cn" params={{ cn: row.cn }} className="flex min-h-11 items-center justify-between gap-3 rounded-md px-1 py-2 hover:bg-soft">
                  <span className="min-w-0">
                    <span className="block font-mono text-sm">{row.cn}</span>
                    <span className="block truncate text-xs text-muted">
                      {formatDate(row.tanggal)} · {row.jenis === "UPDATE HM" ? "Update HM" : row.komponen}
                      {row.hm != null ? ` · HM ${formatHm(row.hm)}` : ""}
                    </span>
                  </span>
                  <span
                    className={`shrink-0 rounded-md px-2 py-1 text-xs font-medium ${cek === "OK" ? "bg-ok-bg text-ok" : "bg-danger-bg text-danger"}`}
                    title={cek === "OK" ? undefined : cek}
                  >
                    {cek === "OK" ? "OK" : "Cek"}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

/** Rows whose CEK is not OK (Excel DASHBOARD "BARIS PERLU DICEK"). */
export function CheckList({ events, checks }: { events: EventRec[]; checks: Map<number, string> }) {
  const rows = events.filter((e) => (checks.get(e.id) ?? "OK") !== "OK").slice(0, 20);
  if (rows.length === 0) return null;
  return (
    <Panel title="Catatan yang perlu dicek" note="Perbaiki lewat Catat, tombol Ubah di riwayat unit.">
      <ul className="-mx-1">
        {rows.map((row) => (
          <li key={row.id} className="border-b border-line last:border-b-0">
            <Link to="/unit/$cn" params={{ cn: row.cn }} className="flex min-h-11 flex-col justify-center rounded-md px-1 py-2 hover:bg-soft">
              <span className="font-mono text-sm">
                {row.cn} · {formatDate(row.tanggal)}
              </span>
              <span className="text-xs text-danger">{checks.get(row.id)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
