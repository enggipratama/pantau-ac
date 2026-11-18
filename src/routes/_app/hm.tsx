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
import { formatAvg, formatDate, formatHm } from "@/lib/format";
import { hmRows, type HmRow } from "@/lib/hm-summary";


export const Route = createFileRoute("/_app/hm")({
  head: ({ matches }) => pageTitle(matches, "HM terakhir"),
  component: HmPage,
});

type SortKey = "cn" | "kategori" | "hmTerakhir" | "tglTerakhir" | "readings" | "avgLog" | "avgUsed";
type Filter = "semua" | "ada" | "belum" | "syarat";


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
            className="min-w-0 w-full sm:w-44"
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

      <HmList rows={shown} resetKey={`${q}|${filter}|${sort.key}|${sort.desc}`} />
    </div>
  );
}

function HmList({ rows, resetKey }: { rows: HmRow[]; resetKey: string }) {
  const page = useLoadMore(rows, 60, resetKey);
  if (rows.length === 0) return <EmptyState message="Tidak ada unit yang cocok." />;
  return (
    <TableFrame label="Ringkasan HM per unit" total={page.total} shown={page.shown} noun="unit" onMore={page.more} step={page.step} maxHeight="">
      <ul className="divide-y divide-line">
        {page.visible.map((row) => (
          <li key={row.cn} className="min-w-0 px-3 py-3 even:bg-soft/30 sm:px-4">
            <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
              <div className="min-w-0">
                <Link to="/unit/$cn" params={{ cn: row.cn }} className="font-mono text-sm font-semibold text-steel hover:underline">{row.cn}</Link>
                <p className="mt-0.5 break-words text-xs text-muted">{[row.kategori || "Kategori belum ada", row.section, row.status !== "Aktif" ? "nonaktif" : ""].filter(Boolean).join(" · ")}</p>
              </div>
              <span className="text-right text-base font-bold tabular-nums text-ink">{formatHm(row.hmTerakhir)} <span className="font-sans text-xs font-normal text-muted">HM</span></span>
            </div>
            <dl className="mt-2 grid min-w-0 grid-cols-3 gap-2 text-xs sm:grid-cols-4">
              <div className="min-w-0"><dt className="text-muted">Tanggal</dt><dd className="break-words">{formatDate(row.tglTerakhir)}</dd></div>
              <div className="min-w-0"><dt className="text-muted">Update HM</dt><dd className="tabular-nums">{row.readings}</dd></div>
              <div className="min-w-0"><dt className="text-muted">HM/hari jadwal</dt><dd className="tabular-nums">{formatAvg(row.avgUsed)}</dd></div>
              <div className="hidden min-w-0 sm:block"><dt className="text-muted">HM/hari catatan</dt><dd className="tabular-nums">{formatAvg(row.avgLog)}</dd></div>
            </dl>
            <details className="group mt-2 rounded-lg border border-line bg-card">
              <summary className="flex min-h-9 cursor-pointer items-center justify-between gap-2 px-3 text-xs font-semibold text-steel">Informasi HM lengkap <span className="text-muted group-open:rotate-180">⌄</span></summary>
              <dl className="grid grid-cols-2 gap-3 border-t border-line p-3 text-xs sm:grid-cols-3">
                <div><dt className="text-muted">Rentang catatan</dt><dd>{row.firstDate ? formatDate(row.firstDate) : "-"} – {row.lastDate ? formatDate(row.lastDate) : "-"}</dd></div>
                <div><dt className="text-muted">HM/hari dari catatan</dt><dd>{formatAvg(row.avgLog)}</dd></div>
                <div><dt className="text-muted">Kelayakan catatan</dt><dd>{row.qualifies ? "Memenuhi syarat" : row.reason || "Belum memenuhi syarat"}</dd></div>
                <div><dt className="text-muted">Sumber HM/hari jadwal</dt><dd>{row.avgUsedSource === "unit" ? "Khusus unit" : row.avgUsedSource === "kategori" ? "Kategori" : "Belum ada"}</dd></div>
                <div><dt className="text-muted">Status unit</dt><dd>{row.status}</dd></div>
              </dl>
            </details>
          </li>
        ))}
      </ul>
    </TableFrame>
  );
}
