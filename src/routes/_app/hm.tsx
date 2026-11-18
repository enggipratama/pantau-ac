import { Gauge as PageIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { pageTitle } from "@/lib/page-title";
import { useSnapshot } from "@/lib/role";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/empty-state";
import { SelectField } from "@/components/select-field";
import { TableFrame } from "@/components/data-table";
import { useLoadMore } from "@/lib/use-load-more";
import { tableClass, tdClass, tdFirstClass, tdNumClass, thClass, thFirstClass, trClass } from "@/lib/table-style";
import { formatAvg, formatDate, formatHm } from "@/lib/format";
import { hmRows, type HmRow } from "@/lib/hm-summary";


export const Route = createFileRoute("/_app/hm")({
  head: ({ matches }) => pageTitle(matches, "HM terakhir"),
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
  const data = useSnapshot();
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
        <p className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-steel"><PageIcon className="h-4 w-4" aria-hidden="true" /> Hour meter / Fleet</p>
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
              <span className="text-xl tabular-nums">{counts[chip.id]}</span>
            </button>
          );
        })}
      </div>

      <div className="relative z-10 rounded-2xl border border-line bg-card px-3 py-3 shadow-sm sm:px-4">
        <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            className="min-w-0 flex-1 basis-full sm:basis-56"
            type="search"
            aria-label="Cari CN, kategori, atau section"
            value={query}
            placeholder="Cari CN, kategori, atau section"
            onChange={(event) => setQuery(event.target.value)}
          />
<SelectField
            label="Urutkan"
            hideLabel
            className="min-w-0 w-full sm:w-44 md:hidden"
            value={`${sort.key}:${sort.desc ? "desc" : "asc"}`}
            onChange={(next) => {
              const [key, dir] = next.split(":");
              setSort({ key: key as SortKey, desc: dir === "desc" });
            }}
            options={[
              { value: "cn:asc", label: "Urut CN" },
              { value: "hmTerakhir:desc", label: "HM terbesar" },
              { value: "tglTerakhir:desc", label: "Catatan terbaru" },
              { value: "tglTerakhir:asc", label: "Catatan terlama" },
              { value: "readings:desc", label: "Update terbanyak" },
            ]}
          />
          <span className="text-xs text-muted" aria-live="polite">
            {shown.length.toLocaleString("id-ID")} unit
          </span>
        </div>
        </div>
      </div>

      <HmList rows={shown} sort={sort} onSort={setSort} resetKey={`${q}|${filter}|${sort.key}|${sort.desc}`} />
    </div>
  );
}

function HmList({
  rows,
  sort,
  onSort,
  resetKey,
}: {
  rows: HmRow[];
  sort: { key: SortKey; desc: boolean };
  onSort: (next: { key: SortKey; desc: boolean }) => void;
  resetKey: string;
}) {
  const page = useLoadMore(rows, 60, resetKey);
  return (
    <>
      {/* Phone: compact cards. */}
      <div className="md:hidden">
        {rows.length === 0 ? (
          <EmptyState message="Tidak ada unit yang cocok." />
        ) : (
          <TableFrame label="Daftar HM per unit" total={page.total} shown={page.shown} noun="unit" onMore={page.more} step={page.step} maxHeight="">
            <ul>
              {page.visible.map((row) => (
                <li key={row.cn} className="border-b border-line px-4 py-3 last:border-b-0 even:bg-[#faf7f1]">
                  <div className="flex items-baseline justify-between gap-3">
                    <Link to="/unit/$cn" params={{ cn: row.cn }} className="inline-flex min-h-11 items-center font-mono text-sm text-steel">
                      {row.cn}
                    </Link>
                    <span className="text-right text-sm tabular-nums">
                      {formatHm(row.hmTerakhir)} <span className="font-sans text-xs text-muted">HM</span>
                    </span>
                  </div>
                  <p className="text-xs text-muted">
                    {[row.kategori || "Kategori belum ada", row.section, row.status !== "Aktif" ? "nonaktif" : ""].filter(Boolean).join(" · ")}
                  </p>
                  <dl className="mt-2 grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <dt className="text-muted">Tanggal</dt>
                      <dd>{formatDate(row.tglTerakhir)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">Update HM</dt>
                      <dd className="tabular-nums">{row.readings}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">HM/hari jadwal</dt>
                      <dd className="tabular-nums">{formatAvg(row.avgUsed)}</dd>
                    </div>
                  </dl>
                  {row.qualifies ? (
                    <p className="mt-1 text-xs text-ok">Dari catatan {formatAvg(row.avgLog)} HM/hari, memenuhi syarat</p>
                  ) : row.reason ? (
                    <p className="mt-1 text-xs text-muted">{row.reason}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          </TableFrame>
        )}
      </div>

      {/* Tablet and up: table with sticky header and CN column. */}
      <div className="hidden md:block">
        <TableFrame label="Tabel HM per unit" total={page.total} shown={page.shown} noun="unit" onMore={page.more} step={page.step}>
          <table className={`${tableClass} min-w-[56rem]`}>
            <thead>
              <tr>
                {COLUMNS.map((column, index) => {
                  const active = sort.key === column.key;
                  return (
                    <th
                      key={column.key}
                      scope="col"
                      aria-sort={active ? (sort.desc ? "descending" : "ascending") : "none"}
                      className={`${index === 0 ? thFirstClass : thClass} py-0 ${column.numeric ? "text-right" : ""}`}
                    >
                      <button
                        type="button"
                        className={`inline-flex min-h-11 items-center gap-1 ${active ? "text-ink" : ""}`}
                        onClick={() => onSort({ key: column.key, desc: sort.key === column.key ? !sort.desc : column.numeric === true })}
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
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={COLUMNS.length} className="px-3 py-6 text-muted">
                    Tidak ada unit yang cocok.
                  </td>
                </tr>
              ) : (
                page.visible.map((row) => (
                  <tr key={row.cn} className={trClass}>
                    <th scope="row" className={`${tdFirstClass} text-left font-normal`}>
                      <Link to="/unit/$cn" params={{ cn: row.cn }} className="-my-2.5 inline-flex min-h-11 items-center font-mono text-steel underline-offset-4 hover:underline">
                        {row.cn}
                      </Link>
                      {row.status !== "Aktif" ? <span className="ml-2 text-xs text-muted">nonaktif</span> : null}
                      {row.section ? <span className="block text-xs text-muted">{row.section}</span> : null}
                    </th>
                    <td className={tdClass}>{row.kategori || <span className="text-muted">Belum ada</span>}</td>
                    <td className={tdNumClass}>{formatHm(row.hmTerakhir)}</td>
                    <td className={`${tdClass} whitespace-nowrap`}>{formatDate(row.tglTerakhir)}</td>
                    <td className={tdNumClass}>
                      {row.readings}
                      {row.firstDate && row.lastDate && row.firstDate !== row.lastDate ? (
                        <span className="block font-sans text-xs text-muted">
                          {formatDate(row.firstDate)} – {formatDate(row.lastDate)}
                        </span>
                      ) : null}
                    </td>
                    <td className={`${tdClass} text-right`}>
                      {row.qualifies ? (
                        <>
                          <span className="tabular-nums">{formatAvg(row.avgLog)}</span>
                          <span className="block text-xs text-ok">Memenuhi syarat</span>
                        </>
                      ) : (
                        <span className="text-xs text-muted">{row.reason}</span>
                      )}
                    </td>
                    <td className={`${tdClass} text-right`}>
                      <span className="tabular-nums">{formatAvg(row.avgUsed)}</span>
                      <span className="block text-xs text-muted">
                        {row.avgUsedSource === "unit" ? "khusus unit" : row.avgUsedSource === "kategori" ? "kategori" : "belum ada"}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </TableFrame>
      </div>
    </>
  );
}
