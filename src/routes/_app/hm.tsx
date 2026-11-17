import { useMemo, useState } from "react";
import { createFileRoute, getRouteApi, Link } from "@tanstack/react-router";
import { fieldClass } from "@/components/ui";
import { formatAvg, formatDate, formatHm } from "@/lib/format";
import { hmRows, type HmRow } from "@/lib/hm-summary";

const appRoute = getRouteApi("/_app");

export const Route = createFileRoute("/_app/hm")({
  head: () => ({ meta: [{ title: "HM terakhir · Pantau AC" }] }),
  component: HmPage,
});

type SortKey = "cn" | "kategori" | "hmTerakhir" | "tglTerakhir" | "readings" | "avgLog" | "avgUsed";
type Filter = "semua" | "ada" | "belum" | "syarat";

const COLUMNS: { key: SortKey; label: string; numeric?: boolean }[] = [
  { key: "cn", label: "CN unit" },
  { key: "kategori", label: "Kategori" },
  { key: "hmTerakhir", label: "HM terakhir", numeric: true },
  { key: "tglTerakhir", label: "Tanggal" },
  { key: "readings", label: "Update HM", numeric: true },
  { key: "avgLog", label: "HM/hari dari catatan", numeric: true },
  { key: "avgUsed", label: "HM/hari dipakai jadwal", numeric: true },
];

function compare(a: HmRow, b: HmRow, key: SortKey): number {
  const x = a[key];
  const y = b[key];
  if (x == null && y == null) return a.cn.localeCompare(b.cn);
  if (x == null) return 1;
  if (y == null) return -1;
  if (typeof x === "number" && typeof y === "number") return x - y || a.cn.localeCompare(b.cn);
  return String(x).localeCompare(String(y)) || a.cn.localeCompare(b.cn);
}

function HmPage() {
  const data = appRoute.useLoaderData();
  const rows = useMemo(() => hmRows(data.units, data.events, data.categories), [data.units, data.events, data.categories]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("semua");
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "cn", desc: false });

  const counts = {
    semua: rows.length,
    ada: rows.filter((row) => row.hmTerakhir != null).length,
    belum: rows.filter((row) => row.hmTerakhir == null).length,
    syarat: rows.filter((row) => row.qualifies).length,
  };
  const q = query.trim().toLowerCase();
  const shown = rows
    .filter((row) => (filter === "ada" ? row.hmTerakhir != null : filter === "belum" ? row.hmTerakhir == null : filter === "syarat" ? row.qualifies : true))
    .filter((row) => !q || `${row.cn} ${row.kategori} ${row.section}`.toLowerCase().includes(q))
    .sort((a, b) => {
      const result = compare(a, b, sort.key);
      const nullLast = a[sort.key] == null || b[sort.key] == null;
      return sort.desc && !nullLast ? -result : result;
    });

  const chips: { id: Filter; label: string }[] = [
    { id: "semua", label: "Semua unit" },
    { id: "ada", label: "Sudah ada HM" },
    { id: "belum", label: "Belum ada HM" },
    { id: "syarat", label: "Catatan cukup" },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">HM terakhir</h1>
        <p className="mt-1 max-w-3xl text-sm text-pretty text-muted">
          Satu baris per unit. HM terakhir diambil dari catatan paling baru (update HM atau ganti komponen); kalau ada beberapa di tanggal yang
          sama, dipakai yang paling besar. HM per hari dari catatan dihitung bila ada minimal 2 update HM berjarak minimal 7 hari. Angka itu hanya
          informasi: jadwal ganti tetap memakai HM per hari kategori, sama seperti Excel.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {chips.map((chip) => {
          const active = filter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => setFilter(chip.id)}
              className={`rounded-xl border px-3 py-2 text-left ${active ? "border-steel bg-steel text-steel-ink" : "border-line bg-card"}`}
            >
              <span className={`block text-xs ${active ? "text-steel-ink/75" : "text-muted"}`}>{chip.label}</span>
              <span className="font-mono text-xl tabular-nums">{counts[chip.id]}</span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <label className="block w-full max-w-sm">
          <span className="mb-1.5 block text-sm text-muted">Cari CN, kategori, atau section</span>
          <input className={fieldClass} value={query} placeholder="Contoh: DT090 atau EXCAVATOR" onChange={(event) => setQuery(event.target.value)} />
        </label>
        <p className="pb-3 text-sm text-muted">{shown.length.toLocaleString("id-ID")} unit tampil</p>
      </div>

      <div className="overflow-x-auto rounded-xl border border-line bg-card">
        <table className="w-full min-w-[56rem] border-separate border-spacing-0 text-left text-sm">
          <thead className="text-xs text-muted">
            <tr>
              {COLUMNS.map((column) => {
                const active = sort.key === column.key;
                return (
                  <th
                    key={column.key}
                    scope="col"
                    aria-sort={active ? (sort.desc ? "descending" : "ascending") : "none"}
                    className={`sticky top-0 border-b border-line bg-soft px-3 py-2 font-medium ${column.numeric ? "text-right" : ""}`}
                  >
                    <button
                      type="button"
                      className={`inline-flex min-h-9 items-center gap-1 ${active ? "text-ink" : ""}`}
                      onClick={() => setSort((current) => ({ key: column.key, desc: current.key === column.key ? !current.desc : column.numeric === true }))}
                    >
                      {column.label}
                      <span aria-hidden="true">{active ? (sort.desc ? "↓" : "↑") : "↕"}</span>
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 ? (
              <tr>
                <td colSpan={COLUMNS.length} className="px-3 py-6 text-muted">
                  Tidak ada unit yang cocok.
                </td>
              </tr>
            ) : (
              shown.map((row) => (
                <tr key={row.cn} className="hover:bg-soft/60">
                  <td className="border-b border-line px-3 py-2">
                    <Link to="/unit/$cn" params={{ cn: row.cn }} className="font-mono text-steel underline-offset-4 hover:underline">
                      {row.cn}
                    </Link>
                    {row.status !== "Aktif" ? <span className="ml-2 text-xs text-muted">nonaktif</span> : null}
                    {row.section ? <span className="block text-xs text-muted">{row.section}</span> : null}
                  </td>
                  <td className="border-b border-line px-3 py-2">{row.kategori || <span className="text-muted">Belum ada</span>}</td>
                  <td className="border-b border-line px-3 py-2 text-right font-mono tabular-nums">{formatHm(row.hmTerakhir)}</td>
                  <td className="border-b border-line px-3 py-2 whitespace-nowrap">{formatDate(row.tglTerakhir)}</td>
                  <td className="border-b border-line px-3 py-2 text-right font-mono tabular-nums">
                    {row.readings}
                    {row.firstDate && row.lastDate && row.firstDate !== row.lastDate ? (
                      <span className="block font-sans text-xs text-muted">
                        {formatDate(row.firstDate)} – {formatDate(row.lastDate)}
                      </span>
                    ) : null}
                  </td>
                  <td className="border-b border-line px-3 py-2 text-right">
                    {row.qualifies ? (
                      <>
                        <span className="font-mono tabular-nums">{formatAvg(row.avgLog)}</span>
                        <span className="block text-xs text-ok">Memenuhi syarat</span>
                      </>
                    ) : (
                      <span className="text-xs text-muted">{row.reason}</span>
                    )}
                  </td>
                  <td className="border-b border-line px-3 py-2 text-right">
                    <span className="font-mono tabular-nums">{formatAvg(row.avgUsed)}</span>
                    <span className="block text-xs text-muted">
                      {row.avgUsedSource === "unit" ? "khusus unit" : row.avgUsedSource === "kategori" ? "kategori" : "belum ada"}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
