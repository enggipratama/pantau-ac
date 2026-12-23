import { useState } from "react";
import { ArrowLeft, ChevronRight, Search } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Modal, StatusBadge } from "@/components/ui";
import { btnPrimary, btnSecondary } from "@/lib/button-style";
import type { ChartDetail } from "@/lib/chart-detail";
import type { StatusName } from "@/lib/engine";

const num = (n: number) => n.toLocaleString("id-ID");
/** Share of a total, Indonesian decimal comma, at most one decimal: "12,5%". */
const pct = (part: number, total: number) =>
  total > 0 ? `${((part / total) * 100).toLocaleString("id-ID", { maximumFractionDigits: 1 })}%` : "0%";

/** Breakdown order, same everywhere: Aman, Siapkan, Segera, Perbarui HM, Lewat. */
const STATUS_ORDER: StatusName[] = ["AMAN", "PREPARE PART", "URGENT PREPARE", "CEK HM", "OVERDUE"];

/**
 * One dialog/drawer for every chart bar/segment tap, always in the same order:
 * title (period/category) + X in the header, total tiles, "cara baca", the
 * segment/status breakdown with count + % of total, then the part/unit list,
 * and a symmetric two-button footer. Everything is derived from the props the
 * callers already pass (title, description, rows, unit, groupLabel, metric).
 */
export function ChartDetailPopup({ detail, onClose }: { detail: ChartDetail | null; onClose: () => void }) {
  if (!detail) return null;
  return (
    <DetailBody
      key={JSON.stringify([detail.title, detail.description, detail.rows.length, detail.rows[0]?.id])}
      detail={detail}
      onClose={onClose}
    />
  );
}

function DetailBody({ detail, onClose }: { detail: ChartDetail; onClose: () => void }) {
  const [group, setGroup] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [summaryQuery, setSummaryQuery] = useState("");
  const grouped = detail.grouped !== false;
  const summary = grouped && group === null;
  const unit = detail.unit ?? "Part";
  const groupLabel = detail.groupLabel ?? "Jenis Part";
  const total = detail.rows.length;

  const groups = new Map<string, number>();
  for (const row of detail.rows) groups.set(row.group, (groups.get(row.group) ?? 0) + 1);
  const ordered = Array.from(groups, ([name, count]) => ({ name, count })).sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name, "id"),
  );

  const selected = group === null ? detail.rows : detail.rows.filter((row) => row.group === group);
  const unitCount = new Set(selected.map((row) => row.cn)).size;

  // Status breakdown of what is on screen (whole selection, or the opened category).
  const statusRows = selected.filter((row) => row.status != null);
  const statusBreakdown = STATUS_ORDER.map((status) => ({
    status,
    count: statusRows.filter((row) => row.status === status).length,
  })).filter((item) => item.count > 0);

  // A search box for a handful of rows is noise: only offer (and apply) it
  // when the list on screen is long enough to need filtering.
  const showSearch = summary ? ordered.length > 6 : selected.length > 6;
  const needle = showSearch ? query.trim().toLocaleLowerCase("id") : "";
  const shownGroups = ordered.filter((g) => g.name.toLocaleLowerCase("id").includes(needle));
  const shownRows = summary
    ? []
    : selected.filter((r) =>
        [r.cn, r.title, r.group, r.description, r.note].join(" ").toLocaleLowerCase("id").includes(needle),
      );

  const backToSummary = () => {
    setGroup(null);
    setQuery(summaryQuery);
  };

  const caraBaca = summary
    ? `Persen tiap kategori = jumlahnya ÷ total ${num(total)} ${unit}. Ketuk kategori untuk daftar part/unit-nya.`
    : group !== null
      ? `${num(selected.length)} dari ${num(total)} ${unit} (${pct(selected.length, total)}) ada di kategori ${group}; tiap kartu = 1 ${unit}.`
      : `Tiap kartu = 1 ${unit}; persen status dari ${num(statusRows.length || total)} ${unit} berstatus.`;

  const tiles: { label: string; value: string; sub?: string }[] = [
    {
      label: group === null ? `Total ${unit} terpilih` : `Total ${unit} di kategori ini`,
      value: `${num(selected.length)} ${unit}`,
      sub: group === null ? undefined : `${pct(selected.length, total)} dari total ${num(total)} ${unit}`,
    },
    { label: "Unit terkait", value: `${num(unitCount)} Unit` },
    { label: groupLabel, value: `${num(ordered.length)} kategori` },
    ...(detail.metric ? [{ label: detail.metric.label, value: detail.metric.value }] : []),
  ];

  return (
    <Modal open title={detail.title} description={detail.description} onClose={onClose} size="lg" scrollList>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
        <div className="shrink-0 space-y-2">
          {group !== null && (
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <button
                type="button"
                aria-label="Kembali ke ringkasan"
                className="-ml-1 inline-flex min-h-8 items-center gap-1 rounded-lg px-1 text-[13px] font-semibold text-steel hover:bg-soft hover:underline"
                onClick={backToSummary}
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Ringkasan
              </button>
              <span className="min-w-0 break-words text-[13px] font-semibold text-ink">
                {group}{" "}
                <span className="font-normal tabular-nums text-muted">
                  · {num(selected.length)} {unit} · {pct(selected.length, total)} dari total
                </span>
              </span>
            </div>
          )}

          <div
            className={`grid grid-cols-2 items-stretch gap-2 [&>*]:min-w-0 ${tiles.length > 3 ? "sm:grid-cols-4" : "max-sm:[&>*:last-child]:col-span-2 sm:grid-cols-3"}`}
          >
            {tiles.map((tile, index) => (
              <div key={tile.label} className={`min-w-0 rounded-xl border px-2.5 py-1.5 ${index === 0 ? "border-steel/40 bg-soft" : "border-line bg-card"}`}>
                <p className="break-words text-[11px] text-muted">{tile.label}</p>
                <p className={`break-words font-semibold tabular-nums ${index === 0 ? "text-lg leading-tight text-steel" : ""}`}>{tile.value}</p>
                {tile.sub ? <p className="break-words text-[11px] tabular-nums text-muted">{tile.sub}</p> : null}
              </div>
            ))}
          </div>

          <p className="rounded-xl border border-line bg-soft/40 px-2.5 py-1.5 text-xs leading-snug text-muted">
            {caraBaca}
          </p>

          {statusBreakdown.length > 0 && (
            <div className="min-w-0">
              <p className="text-xs font-semibold">
                Rincian status{" "}
                <span className="font-normal tabular-nums text-muted">
                  (dari {num(statusRows.length)} {unit} berstatus)
                </span>
              </p>
              <ul className="mt-1 flex flex-wrap gap-1.5" aria-label="Rincian status">
                {statusBreakdown.map((item) => (
                  <li
                    key={item.status}
                    className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-lg border border-line bg-card px-2 py-1 text-xs"
                  >
                    <StatusBadge status={item.status} />
                    <span className="shrink-0 font-semibold tabular-nums">
                      {num(item.count)} {unit} · {pct(item.count, statusRows.length)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {showSearch ? (
          <div className="flex min-w-0 items-center gap-2 rounded-lg border border-field bg-card px-2.5 focus-within:border-steel focus-within:ring-2 focus-within:ring-steel/20">
            <Search className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
            <input
              type="search"
              aria-label={summary ? "Cari kategori" : "Cari rincian"}
              placeholder={summary ? `Cari ${groupLabel.toLocaleLowerCase("id")}` : "Cari kode unit, part, atau keterangan"}
              className="h-9 w-full min-w-0 bg-transparent text-base outline-none placeholder:text-muted md:h-8 md:text-[13px]"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          ) : null}
          <div className="flex flex-wrap justify-between gap-1 text-xs">
            <span className="font-semibold">
              {summary ? `Rincian per ${groupLabel.toLocaleLowerCase("id")}` : "Daftar part / unit"}
            </span>
            <span aria-live="polite" className="tabular-nums text-muted">
              {summary
                ? `${num(shownGroups.length)} dari ${num(ordered.length)} kategori`
                : `${num(shownRows.length)} dari ${num(selected.length)} ${unit}`}
            </span>
          </div>
        </div>

        <div
          key={group ?? "summary"}
          role="region"
          aria-label="Rincian grafik"
          tabIndex={0}
          className="min-h-0 min-w-0 flex-1 space-y-1.5 overflow-x-hidden overflow-y-auto overscroll-contain pr-1"
        >
          {summary ? (
            <ul className="space-y-1.5">
              {shownGroups.map((g) => (
                <li key={g.name} className="min-w-0">
                  <button
                    type="button"
                    title={g.name}
                    aria-label={`${g.name}: ${num(g.count)} ${unit}, ${pct(g.count, total)} dari total. Ketuk untuk daftar part/unit.`}
                    className="block min-h-[44px] w-full min-w-0 rounded-xl border border-line bg-card px-2.5 py-1.5 text-left text-[13px] hover:bg-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel"
                    onClick={() => {
                      setSummaryQuery(query);
                      setQuery("");
                      setGroup(g.name);
                    }}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="min-w-0 flex-1 break-words font-semibold">{g.name}</span>
                      <span className="shrink-0 text-right font-semibold tabular-nums">
                        {num(g.count)} {unit}
                        <span className="block text-[11px] font-normal text-muted">{pct(g.count, total)} dari total</span>
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                    </span>
                    <span className="mt-1 block h-1.5 overflow-hidden rounded-md bg-soft" aria-hidden="true">
                      <span
                        className="block h-full rounded-md bg-steel"
                        style={{ width: `${total > 0 ? Math.max(2, (g.count / total) * 100) : 0}%` }}
                      />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="grid items-stretch gap-1.5 sm:grid-cols-2 [&>*]:min-w-0">
              {shownRows.map((r) => (
                <li key={r.id} className="min-w-0 break-words rounded-xl border border-line bg-card p-2.5 text-[13px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link
                      to="/unit/$cn"
                      params={{ cn: r.cn }}
                      title={r.cn}
                      className="-ml-1 inline-flex min-h-8 min-w-0 items-center break-all rounded-lg px-1 font-mono font-semibold text-steel hover:bg-soft hover:underline"
                    >
                      {r.cn}
                    </Link>
                    {r.status !== undefined && <StatusBadge status={r.status} />}
                  </div>
                  <dl className="mt-2 grid grid-cols-2 gap-1.5">
                    <div className="min-w-0 rounded-lg border border-line bg-soft/50 px-2.5 py-1.5">
                      <dt className="text-[11px] text-muted">Part</dt>
                      <dd className="break-words font-medium leading-snug">{r.title}</dd>
                    </div>
                    <div className="min-w-0 rounded-lg border border-line bg-soft/50 px-2.5 py-1.5">
                      <dt className="text-[11px] text-muted">Keterangan</dt>
                      <dd className="break-words font-medium leading-snug">{r.description || "-"}</dd>
                    </div>
                    {!grouped && r.group && r.group !== r.title ? (
                      <div className="min-w-0 rounded-lg border border-line bg-soft/50 px-2.5 py-1.5">
                        <dt className="text-[11px] text-muted">{groupLabel}</dt>
                        <dd className="break-words font-medium leading-snug">{r.group}</dd>
                      </div>
                    ) : null}
                    {r.note ? (
                      <div className="col-span-2 min-w-0 rounded-lg border border-line bg-soft/50 px-2.5 py-1.5">
                        <dt className="text-[11px] text-muted">Catatan</dt>
                        <dd className="break-words font-medium leading-snug">{r.note}</dd>
                      </div>
                    ) : null}
                  </dl>
                </li>
              ))}
            </ul>
          )}
          {(summary ? shownGroups.length : shownRows.length) === 0 && (
            <p className="px-3 py-3 text-center text-[13px] text-muted">
              {needle ? "Tidak ada hasil pencarian." : "Tidak ada data pada pilihan ini."}
            </p>
          )}
        </div>

        <div className={`grid shrink-0 items-stretch gap-2 border-t border-line pt-2 [&>*]:min-w-0 ${grouped ? "grid-cols-2" : "grid-cols-1"}`}>
          {grouped && !summary ? (
            <button
              type="button"
              className={`${btnSecondary} w-full justify-center`}
              onClick={backToSummary}
            >
              Ringkasan
            </button>
          ) : grouped ? (
            // Already on the summary: no dead disabled button, the left cell
            // carries the total instead so the footer stays symmetric.
            <p className="flex min-w-0 items-center break-words rounded-lg border border-line bg-soft/60 px-2.5 py-1.5 text-xs tabular-nums text-muted">
              Total {num(total)} {unit} · {num(ordered.length)} {groupLabel.toLocaleLowerCase("id")}
            </p>
          ) : null}
          <button type="button" className={`${btnPrimary} w-full justify-center`} onClick={onClose}>
            Tutup
          </button>
        </div>
      </div>
    </Modal>
  );
}
