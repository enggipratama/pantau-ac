import { useMemo, useState } from "react";
import { createFileRoute, getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { btnPrimary, btnSecondary, fieldClass, Picker, StatusBadge } from "@/components/ui";
import { PartCard } from "@/components/part-card";
import { ExcelBar } from "@/components/excel-bar";
import { formatAvg, formatAvgSource, formatDate, formatDayCount, formatHm } from "@/lib/format";
import { countStatus, daysFrom, relativeDay } from "@/lib/insights";
import { monthKey, monthLabel, type PartRow, type StatusName } from "@/lib/engine";

const appRoute = getRouteApi("/_app");

const STATUS_RANK: Record<StatusName, number> = {
  OVERDUE: 0,
  "URGENT PREPARE": 1,
  "PREPARE PART": 2,
  AMAN: 3,
};

type MonitoringSearch = {
  status?: "aksi" | "hm" | "belum" | StatusName;
  section?: string;
  komponen?: string;
  month?: string;
  pasang?: string;
};

function validateSearch(search: Record<string, unknown>): MonitoringSearch {
  const out: MonitoringSearch = {};
  const status = search.status;
  if (status === "aksi" || status === "hm" || status === "belum" || status === "AMAN" || status === "PREPARE PART" || status === "URGENT PREPARE" || status === "OVERDUE") {
    out.status = status;
  }
  if (typeof search.section === "string" && search.section.trim() && search.section.length < 80) out.section = search.section;
  if (typeof search.komponen === "string" && search.komponen.trim() && search.komponen.length < 120) out.komponen = search.komponen;
  if (typeof search.month === "string" && /^\d{4}-\d{2}$/.test(search.month)) out.month = search.month;
  if (typeof search.pasang === "string" && /^\d{4}-\d{2}$/.test(search.pasang)) out.pasang = search.pasang;
  return out;
}

export const Route = createFileRoute("/_app/monitoring")({
  validateSearch,
  component: MonitoringPage,
});

function MonitoringPage() {
  const { parts, components, events, today } = appRoute.useLoaderData();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/monitoring" });
  const [query, setQuery] = useState("");
  const [aktifOnly, setAktifOnly] = useState(true);
  const [view, setView] = useState<"kartu" | "tabel">("kartu");
  const [sort, setSort] = useState<"jadwal" | "sisa" | "unit">("jadwal");
  const [limit, setLimit] = useState(24);
  const [filtersOpen, setFiltersOpen] = useState(Boolean(search.komponen || search.section || search.month || search.pasang));
  const sections = useMemo(
    () => [...new Set(parts.map((part) => part.section || part.site || "Tanpa lokasi"))].sort((a, b) => a.localeCompare(b, "id")),
    [parts],
  );

  function patch(partial: Partial<MonitoringSearch>) {
    navigate({
      replace: true,
      search: (prev) => {
        const next = { ...prev, ...partial };
        return validateSearch(next);
      },
    });
  }

  const scoped = parts.filter((part) => {
    if (!search.pasang && aktifOnly && !part.aktif) return false;
    if (search.komponen && part.komponen !== search.komponen) return false;
    if (search.section && (part.section || part.site || "Tanpa lokasi") !== search.section) return false;
    if (search.month && (!part.tglPlan || monthKey(part.tglPlan) !== search.month)) return false;
    if (search.pasang && monthKey(part.tglGanti) !== search.pasang) return false;
    if (query.trim()) {
      const hay = `${part.cn} ${part.komponen} ${part.section} ${part.site}`.toLowerCase();
      if (!hay.includes(query.trim().toLowerCase())) return false;
    }
    return true;
  });
  const counts = countStatus(scoped);
  const aksi = counts.OVERDUE + counts["URGENT PREPARE"];
  const rows = scoped.filter((part) => {
    if (!search.status) return true;
    if (search.status === "aksi") return part.status === "URGENT PREPARE" || part.status === "OVERDUE";
    if (search.status === "hm") return part.hmGanti == null;
    if (search.status === "belum") return part.hmGanti != null && !part.tglPlan;
    return part.status === search.status;
  });
  const ordered = [...rows].sort((a, b) => {
    if (sort === "unit") return a.cn.localeCompare(b.cn, "id") || a.komponen.localeCompare(b.komponen, "id");
    if (sort === "sisa") return (a.sisaHm ?? Number.POSITIVE_INFINITY) - (b.sisaHm ?? Number.POSITIVE_INFINITY) || a.cn.localeCompare(b.cn, "id");
    const rank = (part: PartRow) => (part.status ? STATUS_RANK[part.status] : 4);
    return rank(a) - rank(b) || (a.tglPlan ?? "9999").localeCompare(b.tglPlan ?? "9999") || a.cn.localeCompare(b.cn, "id");
  });
  const shown = view === "kartu" ? ordered.slice(0, limit) : ordered;

  const chips: { id: MonitoringSearch["status"]; label: string; n: number }[] = [
    { id: "aksi", label: "Perlu tindakan", n: aksi },
    { id: "OVERDUE", label: "Lewat jadwal", n: counts.OVERDUE },
    { id: "URGENT PREPARE", label: "Segera siapkan", n: counts["URGENT PREPARE"] },
    { id: "PREPARE PART", label: "Siapkan part", n: counts["PREPARE PART"] },
    { id: "AMAN", label: "Aman", n: counts.AMAN },
    { id: "hm", label: "HM belum diisi", n: scoped.filter((part) => part.hmGanti == null).length },
    { id: "belum", label: "Belum ada jadwal", n: scoped.filter((part) => part.hmGanti != null && !part.tglPlan).length },
  ];
  const shownUnits = new Set(ordered.map((part) => part.cn));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Daftar komponen</h1>
          <p className="mt-1 text-sm text-muted">
            {ordered.length.toLocaleString("id-ID")} komponen
            {search.month ? `, jadwal ${monthLabel(search.month)}` : ""}
            {search.pasang ? `, dipasang ${monthLabel(search.pasang)}` : ""}.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {chips.map((chip) => {
          const active = search.status === chip.id;
          return (
            <button
              key={chip.label}
              type="button"
              onClick={() => patch({ status: active ? undefined : chip.id })}
              className={`rounded-xl border px-3 py-2 text-left ${active ? "border-steel bg-steel text-steel-ink" : "border-line bg-card"}`}
            >
              <span className={`block text-xs ${active ? "text-steel-ink/75" : "text-muted"}`}>{chip.label}</span>
              <span className="font-mono text-xl tabular-nums">{chip.n}</span>
            </button>
          );
        })}
      </div>

      <button type="button" className={filtersOpen ? btnPrimary : btnSecondary} onClick={() => setFiltersOpen((value) => !value)}>
        {filtersOpen ? "Tutup saringan" : "Saring dan urutkan"}
      </button>

      {filtersOpen ? (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input className={fieldClass} placeholder="Cari nomor unit atau section" value={query} onChange={(event) => setQuery(event.target.value)} />
            <Picker
              label="Komponen"
              value={search.komponen ?? ""}
              placeholder="Semua komponen"
              options={[{ value: "", label: "Semua komponen" }, ...components.map((item) => ({ value: item.nama, label: item.nama }))]}
              onChange={(value) => patch({ komponen: value || undefined })}
            />
            <Picker
              label="Section"
              value={search.section ?? ""}
              placeholder="Semua section"
              options={[{ value: "", label: "Semua section" }, ...sections.map((item) => ({ value: item, label: item }))]}
              onChange={(value) => patch({ section: value || undefined })}
            />
            <Picker
              label="Urutan"
              value={sort}
              placeholder="Urut"
              options={[
                { value: "jadwal", label: "Urut jadwal terdekat" },
                { value: "sisa", label: "Urut sisa HM terkecil" },
                { value: "unit", label: "Urut nomor unit" },
              ]}
              onChange={(value) => setSort(value as "jadwal" | "sisa" | "unit")}
            />
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <button type="button" className={view === "kartu" ? btnPrimary : btnSecondary} onClick={() => setView("kartu")}>
              Kartu
            </button>
            <button type="button" className={`${view === "tabel" ? btnPrimary : btnSecondary} hidden lg:inline-flex`} onClick={() => setView("tabel")}>
              Tabel lengkap
            </button>
            <button type="button" className={aktifOnly ? btnPrimary : btnSecondary} onClick={() => setAktifOnly((value) => !value)}>
              {aktifOnly ? "Hanya yang terpasang" : "Termasuk yang sudah diganti"}
            </button>
          </div>
        </div>
      ) : null}

      {(search.month || search.pasang) && (
        <div className="flex flex-wrap gap-2">
          {search.month ? (
            <button type="button" className={btnSecondary} onClick={() => patch({ month: undefined })}>
              Jadwal {monthLabel(search.month)} · hapus filter
            </button>
          ) : null}
          {search.pasang ? (
            <button type="button" className={btnSecondary} onClick={() => patch({ pasang: undefined })}>
              Dipasang {monthLabel(search.pasang)} · hapus filter
            </button>
          ) : null}
        </div>
      )}

      <ExcelBar
        quiet
        parts={ordered}
        events={events.filter((event) => shownUnits.has(event.cn))}
        all={{ parts, events }}
        today={today}
      />

      {view === "kartu" ? (
        ordered.length === 0 ? (
          <p className="rounded-xl border border-line bg-card px-4 py-6 text-sm text-muted">Tidak ada komponen untuk filter ini.</p>
        ) : (
          <div className="space-y-3">
            <div className="grid items-start gap-3 lg:grid-cols-2">
              {shown.map((part) => (
                <PartCard key={part.id} part={part} today={today} />
              ))}
            </div>
            {shown.length < ordered.length ? (
              <button type="button" className={`${btnSecondary} w-full`} onClick={() => setLimit((value) => value + 24)}>
                Tampilkan lagi · {shown.length} dari {ordered.length}
              </button>
            ) : null}
          </div>
        )
      ) : (
      <>
      <p className="text-sm text-muted lg:hidden">Tabel lengkap hanya muat di layar lebar. Di ponsel pakai tampilan kartu.</p>
      <div className="hidden overflow-x-auto rounded-xl border border-line bg-card lg:block">
        <table className="w-full min-w-[92rem] border-separate border-spacing-0 text-left text-xs">
          <thead className="text-muted">
            <tr className="bg-soft">
              <th className="bg-soft px-2 py-2 font-medium" colSpan={6}>
                Unit
              </th>
              <th className="bg-soft px-2 py-2 font-medium" colSpan={2}>
                Catatan HM
              </th>
              <th className="bg-soft px-2 py-2 font-medium" colSpan={5}>
                Komponen yang dipasang
              </th>
              <th className="bg-soft px-2 py-2 font-medium" colSpan={10}>
                Jadwal ganti
              </th>
              <th className="bg-soft px-2 py-2 font-medium">Hasil cek</th>
              <th className="bg-soft px-2 py-2 font-medium" colSpan={3}>
                Kondisi
              </th>
            </tr>
            <tr className="border-b border-line">
              {HEADS.map((label) => (
                <th
                  key={label}
                  className={`whitespace-nowrap border-b border-line bg-card px-2 py-2 font-medium ${label === "Nomor unit" ? "sticky left-0 z-20" : ""}`}
                >
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ordered.map((part) => {
              const days = part.tglPlan ? daysFrom(today, part.tglPlan) : null;
              return (
                <tr key={part.id} className="hover:bg-soft/60">
                  <td className="sticky left-0 z-10 whitespace-nowrap border-b border-line bg-card px-2 py-2">
                    <Link to="/unit/$cn" params={{ cn: part.cn }} className="font-mono">
                      {part.cn}
                    </Link>
                  </td>
                  <Td>{part.model || "-"}</Td>
                  <Td>{part.eqType || "-"}</Td>
                  <Td>{part.site || "-"}</Td>
                  <Td>{part.kategori || "-"}</Td>
                  <Td>{part.section || "-"}</Td>
                  <Num>{formatHm(part.hmTerakhir)}</Num>
                  <Td>{formatDate(part.tglHm)}</Td>
                  <Td>{part.komponen}</Td>
                  <Num>{formatHm(part.spoHm)}</Num>
                  <Td>{formatDate(part.tglGanti)}</Td>
                  <Num>{formatHm(part.hmGanti)}</Num>
                  <Td>{part.problem || "-"}</Td>
                  <Num>{formatHm(part.aktual)}</Num>
                  <Num>{formatHm(part.estimasi)}</Num>
                  <Num>{formatHm(part.hmPlanNext)}</Num>
                  <Num>{formatHm(part.sisaHm)}</Num>
                  <Num>{formatAvg(part.avg)}</Num>
                  <Td>{formatAvgSource(part.avgSumber)}</Td>
                  <Num>{formatDayCount(part.sisaHari)}</Num>
                  <Td>{formatDate(part.tglDasar)}</Td>
                  <td className="whitespace-nowrap border-b border-line px-2 py-2">
                    {formatDate(part.tglPlan)}
                    <span className="block text-muted">{days == null ? "" : relativeDay(days)}</span>
                  </td>
                  <td className="whitespace-nowrap border-b border-line px-2 py-2">
                    {part.aktif ? <StatusBadge status={part.status} /> : <span className="text-xs text-muted">Sudah diganti</span>}
                  </td>
                  <td className={`whitespace-nowrap border-b border-line px-2 py-2 ${part.cek === "OK" ? "text-ok" : "text-danger"}`}>{part.cek}</td>
                  <Td>{part.aktif ? "Ya" : "Sudah diganti"}</Td>
                  <Td>{part.aktif ? "Masih terpasang" : "Sudah diganti lagi"}</Td>
                  <Num>{formatHm(part.lifetimeRiwayat)}</Num>
                </tr>
              );
            })}
          </tbody>
        </table>
        {ordered.length === 0 && <p className="px-3 py-6 text-sm text-muted">Tidak ada baris untuk filter ini.</p>}
      </div>
      </>
      )}
    </div>
  );
}

const HEADS = [
  "Nomor unit",
  "Model",
  "Tipe alat",
  "Lokasi",
  "Kategori",
  "Section",
  "HM terakhir",
  "Tanggal HM",
  "Komponen",
  "Target HM",
  "Tanggal pasang",
  "HM saat pasang",
  "Kerusakan",
  "Umur pakai",
  "Perkiraan umur",
  "HM saat ganti",
  "Sisa HM",
  "HM per hari",
  "Angka dari",
  "Sisa hari",
  "Dihitung sejak",
  "Jadwal ganti",
  "Status",
  "Hasil cek",
  "Masih terpasang",
  "Keterangan",
  "Umur sampai diganti",
];

function Td({ children }: { children: string }) {
  return <td className="whitespace-nowrap border-b border-line px-2 py-2">{children}</td>;
}

function Num({ children }: { children: string }) {
  return <td className="whitespace-nowrap border-b border-line px-2 py-2 text-right font-mono tabular-nums">{children}</td>;
}
