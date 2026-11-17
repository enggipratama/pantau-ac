import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Modal, StatusBadge } from "@/components/ui";
import { useIsAdmin } from "@/lib/role";
import { STATUS_FILL_CLASS } from "@/lib/status-style";
import { cardNumbers, signedDays, signedHm } from "@/lib/part-display";
import { formatAvg, formatAvgSource, formatDate, formatHm } from "@/lib/format";
import { daysFrom, relativeDay } from "@/lib/insights";
import type { PartRow, StatusName } from "@/lib/engine";


const MEANING: Record<StatusName, string> = {
  AMAN: "Masih lebih dari 2 bulan.",
  "PREPARE PART": "Jatuh tempo dalam 1 sampai 2 bulan.",
  "URGENT PREPARE": "Jatuh tempo dalam 1 bulan.",
  OVERDUE: "Jadwal ganti sudah lewat.",
};

export function PartCard({ part, today, showUnit = true }: { part: PartRow; today: string; showUnit?: boolean }) {
  const [open, setOpen] = useState(false);
  const isAdmin = useIsAdmin();
  const days = part.tglPlan ? daysFrom(today, part.tglPlan) : null;
  const nums = cardNumbers(part, today);
  const percent = nums.percent;
  const late = nums.sisaHari != null && nums.sisaHari < 0;
  const width = percent == null ? 0 : Math.min(100, Math.max(0, percent));

  return (
    <article className="flex h-full flex-col overflow-hidden rounded-xl border border-line bg-card">
      <div className="flex items-start justify-between gap-3 p-4 pb-0">
        <div className="min-w-0">
          {showUnit ? (
            <Link to="/unit/$cn" params={{ cn: part.cn }} className="-my-3 inline-flex min-h-11 items-center font-mono text-xs font-medium text-steel">
              {part.cn}
            </Link>
          ) : null}
          <h3 className="truncate text-base font-semibold leading-snug" title={part.komponen}>
            {part.komponen}
          </h3>
          <p className="truncate text-sm text-muted">
            {[part.problem, part.section || part.site].filter(Boolean).join(" · ") || "Lokasi belum diisi"}
          </p>
        </div>
        {part.aktif ? <StatusBadge status={part.status} /> : <span className="shrink-0 rounded-md bg-soft px-2 py-1 text-xs text-muted">Sudah diganti</span>}
      </div>

      <div className="px-4 pt-3">
        <div className="mb-1.5 flex items-baseline justify-between gap-3 text-xs text-muted">
          <span>
            {nums.estimated ? "Perkiraan umur pakai" : "Umur pakai"} {formatHm(nums.used)} HM
            {nums.estimated ? <span className="block">HM unit belum diperbarui sejak pasang</span> : null}
          </span>
          <span className="shrink-0">{percent == null ? "Target belum diisi" : `${percent.toLocaleString("id-ID")}%`}</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-soft" aria-hidden="true">
          <div className={`h-1.5 rounded-full ${part.status ? STATUS_FILL_CLASS[part.status] : "bg-steel"}`} style={{ width: `${width}%` }} />
        </div>
        {part.aktif && part.status ? <p className="mt-1.5 text-xs text-muted">{MEANING[part.status]}</p> : null}
      </div>

      <dl className="mx-4 mt-3 grid grid-cols-3 overflow-hidden rounded-lg border border-line">
        <Meter label={nums.estimated ? "Sisa HM (kira-kira)" : "Sisa HM"} value={signedHm(nums.sisaHm)} danger={(nums.sisaHm ?? 0) < 0} />
        <Meter label="Sisa hari" value={signedDays(nums.sisaHari)} danger={late} />
        <Meter label="Jadwal" value={days == null ? formatDate(part.tglPlan) : relativeDay(days)} />
      </dl>

      {part.hmGanti == null ? <p className="mx-4 mt-3 text-sm text-pretty text-amber">Angka HM belum diisi.</p> : null}
      {part.hmGanti != null && part.cek !== "OK" ? <p className="mx-4 mt-3 text-sm text-pretty text-danger">{part.cek}</p> : null}

      <div className="min-h-3 flex-1" />
      <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-1">
        {isAdmin ? (
          <Link to="/input" search={{ edit: part.id }} className="inline-flex min-h-11 items-center text-sm font-medium text-steel">
            {part.hmGanti == null ? "Isi angka HM" : "Ubah catatan"}
          </Link>
        ) : (
          <span />
        )}
        <button type="button" className="inline-flex min-h-11 items-center text-sm font-medium text-steel" aria-haspopup="dialog" onClick={() => setOpen(true)}>
          Semua indikator
        </button>
      </div>
      <Modal
        open={open}
        size="lg"
        title={`${showUnit ? `${part.cn} · ` : ""}${part.komponen}`}
        description={[part.problem, part.section || part.site].filter(Boolean).join(" · ") || undefined}
        onClose={() => setOpen(false)}
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {part.aktif ? <StatusBadge status={part.status} /> : <span className="rounded-md bg-soft px-2 py-1 text-xs text-muted">Sudah diganti</span>}
            {part.aktif && part.status ? <span className="text-xs text-muted">{MEANING[part.status]}</span> : null}
          </div>
          <FactGroup
            title="Unit"
            rows={[
              ["Model", part.model || "-"],
              ["Tipe alat", part.eqType || "-"],
              ["Lokasi", part.site || "-"],
              ["Section", part.section || "-"],
              ["Kategori", part.kategori || "-"],
            ]}
          />
          <FactGroup
            title="Angka HM"
            rows={[
              ["Target", formatHm(part.spoHm)],
              ["Tanggal pasang", formatDate(part.tglGanti)],
              ["HM saat pasang", formatHm(part.hmGanti)],
              ["HM terakhir", formatHm(part.hmTerakhir)],
              ["Tanggal HM", formatDate(part.tglHm)],
              ["Perkiraan umur", formatHm(part.estimasi)],
              ["HM saat ganti", formatHm(part.hmPlanNext)],
              ["HM per hari", formatAvg(part.avg)],
              ["Angka dari", formatAvgSource(part.avgSumber)],
            ]}
          />
          <FactGroup
            title="Jadwal"
            rows={[
              ["Dihitung sejak", formatDate(part.tglDasar)],
              ["Jadwal ganti", formatDate(part.tglPlan)],
              ["Masih terpasang", part.aktif ? "Ya" : "Sudah diganti"],
              ["Umur sampai diganti", formatHm(part.lifetimeRiwayat)],
              ["Hasil cek", part.cek],
            ]}
          />
          {isAdmin ? (
            <Link to="/input" search={{ edit: part.id }} className="inline-flex min-h-11 items-center text-sm font-medium text-steel">
              {part.hmGanti == null ? "Isi angka HM" : "Ubah catatan"}
            </Link>
          ) : null}
        </div>
      </Modal>
    </article>
  );
}

function Meter({ label, value, danger = false }: { label: string; value: string; danger?: boolean }) {
  return (
    <div className="border-l border-line px-2 py-2 first:border-l-0">
      <dt className="text-[11px] text-muted">{label}</dt>
      <dd className={`mt-0.5 text-sm leading-snug font-medium tabular-nums ${danger ? "text-danger" : ""}`}>{value}</dd>
    </div>
  );
}

function FactGroup({ title, rows }: { title: string; rows: [string, string][] }) {
  return (
    <section>
      <h4 className="text-xs font-semibold tracking-wide text-muted uppercase">{title}</h4>
      <dl className="mt-1 grid grid-cols-2 gap-x-4 sm:grid-cols-3">
        {rows.map(([label, value]) => (
          <div key={label} className="min-w-0 border-b border-line/70 py-1.5">
            <dt className="text-[11px] text-muted">{label}</dt>
            <dd className="text-sm leading-snug text-pretty">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
