import { Input } from "@/components/ui/input";
import { useState } from "react";
import { ArrowLeft, ChevronRight, Search } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Modal, StatusBadge } from "@/components/ui";
import { DialogFooter } from "@/components/ui/dialog";
import { btnPrimary, btnSecondary } from "@/lib/button-style";
import { popupFactWide } from "@/lib/popup-facts";
import type { ChartDetail } from "@/lib/chart-detail";
import type { StatusName } from "@/lib/engine";

const num = (n: number) => n.toLocaleString("id-ID");
/** Breakdown order, same everywhere: Aman, Siapkan, Segera, Perbarui HM, Lewat. */
const STATUS_ORDER: StatusName[] = ["AMAN", "PREPARE PART", "URGENT PREPARE", "CEK HM", "OVERDUE"];

/**
 * One dialog/drawer for every chart bar/segment tap, always in the same order:
 * title (period/category) + X in the header, total tiles, status counts when applicable, then the part/unit list,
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

  const groups = new Map<string, number>();
  for (const row of detail.rows) groups.set(row.group, (groups.get(row.group) ?? 0) + 1);
  const ordered = Array.from(groups, ([name, count]) => ({ name, count })).sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name, "id"),
  );

  const selected = group === null ? detail.rows : detail.rows.filter((row) => row.group === group);
  const unitCount = new Set(selected.map((row) => row.cn)).size;

  // Status breakdown of what is on screen (whole selection, or the opened category).
  const statusRows = selected.filter((row) => row.status != null);
  const unclassifiedCount = selected.filter((row) => row.status === null).length;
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
        [r.cn, r.title, r.group, r.description, r.note, r.missingData,...(r.facts??[]).map(f=>f.value)].join(" ").toLocaleLowerCase("id").includes(needle),
      );

  const backToSummary = () => {
    setGroup(null);
    setQuery(summaryQuery);
  };

  const tiles: { label: string; value: string }[] = [
    { label: "Total", value: `${num(selected.length)} ${unit.toLocaleLowerCase("id-ID")}` },
    { label: "Unit terkait", value: `${num(unitCount)} unit` },
    ...(summary ? [{ label: groupLabel, value: `${num(ordered.length)} ${groupLabel.toLocaleLowerCase("id-ID").includes("unit") ? "unit" : groupLabel.toLocaleLowerCase("id-ID").includes("jenis") ? "jenis" : "kategori"}` }] : []),
    ...(detail.metric ? [{ label: detail.metric.label, value: detail.metric.value }] : []),
  ];

  return (
    <Modal open title={detail.title} description={detail.description} onClose={onClose} size="lg">
      <div className="min-w-0 space-y-1.5">
        <div className="space-y-1.5">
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
                  · {num(selected.length)} {unit}
                </span>
              </span>
            </div>
          )}

          <div
            className="detail-card-grid summary-facts-grid summary-facts-grid--wide gap-1.5"
          >
            {tiles.map((tile, index) => (
              <div key={tile.label} className="fact-tile">
                <p className="break-words text-[11px] text-muted">{tile.label}</p>
                <p className={`break-words text-[13px] font-semibold leading-snug tabular-nums ${index === 0 ? "text-steel" : ""}`}>{tile.value}</p>
              </div>
            ))}
          </div>

          {(statusBreakdown.length > 0 || unclassifiedCount > 0) && (
            <div className="min-w-0">
              <p className="text-xs font-semibold">
                Status part terpasang
              </p>
              <ul className="mt-1 flex flex-wrap gap-1.5" aria-label="Rincian status">
                {statusBreakdown.map((item) => (
                  <li
                    key={item.status}
                    className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-xl border border-line bg-card px-2.5 py-1.5 text-xs"
                  >
                    <StatusBadge status={item.status} />
                    <span className="shrink-0 font-semibold tabular-nums">
                      {num(item.count)} part
                    </span>
                  </li>
                ))}
                {unclassifiedCount > 0 ? <li className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-card px-2.5 py-1.5 text-xs text-muted">Data belum lengkap <strong className="tabular-nums text-ink">{num(unclassifiedCount)} part</strong></li> : null}
              </ul>
            </div>
          )}

          {showSearch ? (
          <div className="relative min-w-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <Input
              type="search"
              aria-label={summary ? "Cari kategori" : "Cari rincian"}
              placeholder={summary ? `Cari ${groupLabel.toLocaleLowerCase("id")}` : "Cari kode unit, part, atau keterangan"}
              className="pl-9"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          ) : null}
          <div className="flex flex-wrap justify-between gap-1 text-xs">
            <span className="font-semibold">
              {summary ? `Pilih ${groupLabel.toLocaleLowerCase("id-ID")}` : `Daftar ${unit.toLocaleLowerCase("id-ID")}`}
            </span>
            <span aria-live="polite" className="tabular-nums text-muted">
              {needle ? (summary
                ? `${num(shownGroups.length)} dari ${num(ordered.length)} kategori`
                : `${num(shownRows.length)} dari ${num(selected.length)} ${unit}`) : null}
            </span>
          </div>
        </div>

        <div
          key={group ?? "summary"}
          role="region"
          aria-label="Daftar rincian"
          className="min-w-0 space-y-1.5"
        >
          {summary ? (
            <ul className="space-y-1.5">
              {shownGroups.map((g) => (
                <li key={g.name} className="min-w-0">
                  <button
                    type="button"
                    title={g.name}
                    aria-label={`${g.name}: ${num(g.count)} ${unit}. Lihat daftar.`}
                    className="block min-h-9 w-full min-w-0 rounded-xl border border-line bg-card px-2.5 py-1.5 text-left text-[13px] hover:bg-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel"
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
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="detail-card-grid popup-record-list gap-1.5">
              {shownRows.map((r) => (
                <li key={r.id} className="min-w-0 break-words rounded-xl border border-line bg-card p-2 text-[13px] sm:p-2.5">
                  <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5">
                    <Link
                      to="/unit/$cn"
                      params={{ cn: r.cn }}
                      title={r.cn}
                      className="-ml-1 inline-flex min-h-8 min-w-0 items-center break-words rounded-lg px-1 font-mono font-semibold text-steel hover:bg-soft hover:underline"
                    >
                      {r.cn}
                    </Link>
                    {r.facts ? <span className="min-w-0 break-words font-semibold text-ink">{r.title}</span> : null}
                    </div>
                    {r.status !== undefined && <StatusBadge status={r.status} reason={r.missingData} />}
                  </div>
                  {r.facts?<div className="space-y-1.5">
                    <dl className="detail-card-grid summary-facts-grid chart-row-facts gap-1.5">
                      {r.facts.map(f=><div className="fact-tile" data-popup-wide={popupFactWide(f.label, f.value) || undefined} key={f.label}><dt>{f.label}</dt><dd className="detail-value" title={f.value} tabIndex={f.value.length>60?0:undefined}>{f.value}</dd></div>)}
                    </dl>
                    {r.missingData?<dl className="fact-tile"><dt>Data yang kurang</dt><dd className="detail-value text-amber">{r.missingData}{r.fixData?<span className="mt-0.5 block text-[11px] font-normal text-muted">{r.fixData}</span>:null}</dd></dl>:null}
                  </div>:<dl className="detail-card-grid summary-facts-grid chart-row-facts mt-1.5 gap-1.5">
                    <div className="fact-tile"><dt>{r.title==="Catatan HM"?"Jenis catatan":"Part"}</dt><dd className="detail-value" tabIndex={r.title.length>60?0:undefined}>{r.title}</dd>
                    </div>
                    <div className="fact-tile" data-popup-wide><dt>Keterangan</dt><dd className="detail-value" tabIndex={(r.description?.length??0)>60?0:undefined}>{r.description || "-"}</dd>
                    </div>
                    {!grouped && r.group && r.group !== r.title ? (
                      <div className="fact-tile"><dt>{groupLabel}</dt><dd className="detail-value" tabIndex={r.group.length>60?0:undefined}>{r.group}</dd>
                      </div>
                    ) : null}
                    {r.missingData ? (
                      <div className="fact-tile" data-popup-wide><dt>Data yang kurang</dt><dd className="detail-value text-amber" tabIndex={r.missingData.length>60?0:undefined}>{r.missingData}</dd>{r.fixData ? <p className="mt-0.5 text-[11px] text-muted">{r.fixData}</p> : null}</div>
                    ) : null}
                    {r.note ? (
                      <div className="fact-tile" data-popup-wide><dt>Catatan</dt><dd className="detail-value detail-value--note" tabIndex={r.note.length>60?0:undefined}>{r.note}</dd>
                      </div>
                    ) : null}
                  </dl>}
                </li>
              ))}
            </ul>
          )}
          {(summary ? shownGroups.length : shownRows.length) === 0 && (
            <p className="px-2.5 py-2 text-center text-[13px] text-muted">
              {needle ? "0 hasil sesuai cari." : "0 data pada pilihan ini."}
            </p>
          )}
        </div>

        <DialogFooter>
          {grouped && !summary ? (
            <button type="button" className={`${btnSecondary} w-full justify-center`} onClick={backToSummary}>Ringkasan</button>
          ) : null}
          <button type="button" className={`${btnPrimary} w-full justify-center`} onClick={onClose}>Tutup</button>
        </DialogFooter>
      </div>
    </Modal>
  );
}
