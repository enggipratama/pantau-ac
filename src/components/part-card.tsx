import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Modal, StatusBadge } from "@/components/ui";
import { Alert } from "@/components/alert";
import { btnGhost } from "@/lib/button-style";
import { useIsAdmin } from "@/lib/role";
import { STATUS_FILL_CLASS } from "@/lib/status-style";
import { cardNumbers, hmFigure, signedDays, signedHm, type AvgCheck } from "@/lib/part-display";
import { formatAvg, formatAvgSource, formatDate, formatHm } from "@/lib/format";
import { daysFrom, relativeDay } from "@/lib/insights";
import type { PartRow, StatusName } from "@/lib/engine";


const MEANING: Record<StatusName, string> = {
  AMAN: "Masih lebih dari 2 bulan.",
  "PREPARE PART": "Jatuh tempo dalam 1 sampai 2 bulan.",
  "URGENT PREPARE": "Jatuh tempo dalam 1 bulan.",
  OVERDUE: "Jadwal ganti sudah lewat.",
};

export function PartCard({ part, today, showUnit = true, avgCheck = null }: { part: PartRow; today: string; showUnit?: boolean; avgCheck?: AvgCheck | null }) {
  const [open, setOpen] = useState(false);
  const isAdmin = useIsAdmin();
  const days = part.tglPlan ? daysFrom(today, part.tglPlan) : null;
  const nums = cardNumbers(part, today);
  const fig = hmFigure(part, today);
  const percent = fig ? fig.percent : nums.percent;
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
          {fig ? (
            <span className="min-w-0">
              <span className="text-ink">
                Umur pakai <span className="font-mono tabular-nums">{formatHm(fig.used)}</span>
                {fig.spo != null ? <span className="font-mono tabular-nums"> / {formatHm(fig.spo)}</span> : null} HM
              </span>{" "}
              <span className={`rounded px-1 py-px text-[11px] font-medium ${fig.kind === "estimasi" ? "bg-soft text-ink" : "bg-ok-bg text-ok"}`}>{fig.kind === "estimasi" ? "est." : "aktual"}</span>
              {fig.kind === "estimasi" ? (
                <span>
                  {" "}· aktual <span className="font-mono tabular-nums">{formatHm(fig.actualUsed)}</span> per {formatDate(fig.actualDate)}
                </span>
              ) : (
                <span> · per {formatDate(fig.actualDate)}</span>
              )}
            </span>
          ) : (
            <span>Umur pakai belum bisa dihitung</span>
          )}
          <span className="shrink-0">{percent == null ? "Target belum diisi" : `${percent.toLocaleString("id-ID")}%`}</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-soft" aria-hidden="true">
          <div className={`h-1.5 rounded-full ${part.status ? STATUS_FILL_CLASS[part.status] : "bg-steel"}`} style={{ width: `${width}%` }} />
        </div>
        {part.aktif && part.status && part.status !== "OVERDUE" && part.status !== "URGENT PREPARE" ? <p className="mt-1.5 text-xs text-muted">{MEANING[part.status]}</p> : null}
      </div>

      <dl className="mx-4 mt-3 grid grid-cols-3 overflow-hidden rounded-lg border border-line">
        <Meter label={fig?.kind === "estimasi" ? "Sisa HM (est.)" : "Sisa HM"} value={signedHm(fig ? fig.sisaHm : nums.sisaHm)} danger={((fig ? fig.sisaHm : nums.sisaHm) ?? 0) < 0} />
        <Meter label="Sisa hari" value={signedDays(nums.sisaHari)} danger={late} />
        <Meter label="Jadwal" value={days == null ? formatDate(part.tglPlan) : relativeDay(days)} />
      </dl>

      <DueAlert part={part} days={days} />
      {avgCheck?.suspect ? (
        <p className="mx-4 mt-2">
          <span
            className="inline-flex items-center rounded bg-amber-bg px-1.5 py-0.5 text-[11px] font-medium text-amber"
            title={`Perkiraan naik ${formatHm(avgCheck.predicted)} HM, hour meter naik ${formatHm(avgCheck.actual)} HM (${formatDate(avgCheck.fromDate)} sampai ${formatDate(avgCheck.toDate)}).`}
          >
            Rata-rata HM/hari perlu dicek
          </span>
        </p>
      ) : null}
      {part.hmGanti == null ? (
        <Alert tone="warning" compact live="off" className="mx-4 mt-3" title="Angka HM belum diisi">
          Jadwal ganti belum bisa dihitung.
        </Alert>
      ) : null}
      {part.hmGanti != null && part.cek !== "OK" ? (
        <Alert tone="danger" compact live="off" className="mx-4 mt-3" title="Catatan perlu dicek">
          {part.cek}
        </Alert>
      ) : null}

      <div className="min-h-3 flex-1" />
      <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-1">
        {isAdmin ? (
          <Link to="/input" search={{ edit: part.id }} className={`${btnGhost} -ml-4`}>
            {part.hmGanti == null ? "Isi angka HM" : "Ubah catatan"}
          </Link>
        ) : (
          <span />
        )}
        <button type="button" className={`${btnGhost} -mr-4`} aria-haspopup="dialog" onClick={() => setOpen(true)}>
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
            <Link to="/input" search={{ edit: part.id }} className={`${btnGhost} -ml-4`}>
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

/** Overdue: red with the real days late. Due within a month: orange with days left. */
export function DueAlert({ part, days, className = "mx-4 mt-3" }: { part: PartRow; days: number | null; className?: string }) {
  if (!part.aktif || days == null || !part.tglPlan) return null;
  if (part.status === "OVERDUE") {
    const late = Math.max(1, -days);
    return (
      <Alert tone="danger" compact live="off" className={className} title={`Lewat ${late.toLocaleString("id-ID")} hari`}>
        Jadwal ganti {formatDate(part.tglPlan)} sudah lewat.
      </Alert>
    );
  }
  if (part.status === "URGENT PREPARE") {
    return (
      <Alert tone="caution" compact live="off" className={className} title={days <= 0 ? "Jatuh tempo hari ini" : `Ganti dalam ${days.toLocaleString("id-ID")} hari`}>
        Siapkan part sebelum {formatDate(part.tglPlan)}.
      </Alert>
    );
  }
  return null;
}
