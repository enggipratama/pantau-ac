import { useState } from "react";
import { ClipboardPenLine, Info, UserRound } from "lucide-react";
import { Link, useRouter } from "@tanstack/react-router";
import { Modal, StatusBadge } from "@/components/ui";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/alert";
import { btnSecondary } from "@/lib/button-style";
import { useIsAdmin, useSnapshot } from "@/lib/role";
import { EditEvent } from "@/components/edit-event";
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

export function PartCard({ part, today, showUnit = true, avgCheck = null, compact = false, denseMobile = false }: { part: PartRow; today: string; showUnit?: boolean; avgCheck?: AvgCheck | null; compact?: boolean; denseMobile?: boolean }) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const isAdmin = useIsAdmin();
  const snapshot = useSnapshot();
  const router = useRouter();
  const editRecord = snapshot.events.find((event) => event.id === part.id);
  const days = part.tglPlan ? daysFrom(today, part.tglPlan) : null;
  const nums = cardNumbers(part, today);
  const fig = hmFigure(part, today);
  const percent = fig ? fig.percent : nums.percent;
  const late = nums.sisaHari != null && nums.sisaHari < 0;
  const width = percent == null ? 0 : Math.min(100, Math.max(0, percent));

  return (
    <article className="group flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-[0_4px_20px_rgba(20,45,65,0.05)] transition-[box-shadow,border-color] hover:border-steel/30 hover:shadow-[0_12px_32px_rgba(20,45,65,0.1)]">
      <div className={`flex flex-wrap items-start justify-between gap-2 p-3.5 pb-0 sm:flex-nowrap ${compact ? "sm:p-3.5 sm:pb-0" : "sm:p-5 sm:pb-0"} ${denseMobile ? "!gap-1.5 !p-2.5 !pb-0 sm:!p-3.5 sm:!pb-0" : ""}`}>
        <div className="min-w-0 flex-1 basis-[9rem]">
          {showUnit ? (
            <Link to="/unit/$cn" params={{ cn: part.cn }} className="-my-3 inline-flex min-h-11 items-center font-mono text-xs font-medium text-steel">
              {part.cn}
            </Link>
          ) : null}
          <h3 className={`break-words font-semibold leading-snug ${compact ? "text-sm sm:text-[0.94rem]" : "text-[clamp(1rem,3.8vw,1.14rem)]"} ${denseMobile ? "!text-[12px] sm:!text-sm" : ""}`} title={part.komponen}>
            {part.komponen}
          </h3>
          <p className={`break-words text-xs leading-relaxed text-muted sm:text-sm ${denseMobile ? "!text-[10px] sm:!text-xs" : ""}`}>
            {[part.problem, part.section || part.site].filter(Boolean).join(" · ") || "Lokasi belum diisi"}
          </p>
          {!compact ? <p className="mt-1 flex items-center gap-1.5 break-words text-xs text-muted"><UserRound className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> Mekanik: {part.mechanicName || "Belum dicatat"}</p> : null}
        </div>
        {denseMobile ? (
          <>
            <span className="max-w-full lg:hidden">
              <Badge tone={part.status === "OVERDUE" ? "danger" : part.status === "URGENT PREPARE" ? "warning" : part.status === "PREPARE PART" ? "warning" : "ok"}
                className="max-w-full !whitespace-normal !px-2 !py-0.5 !text-[10px] !leading-tight">
                {part.aktif ? (part.status === "OVERDUE" ? "Lewat jadwal" : part.status === "URGENT PREPARE" ? "Segera siapkan" : part.status === "PREPARE PART" ? "Siapkan part" : "Aman") : "Riwayat"}
              </Badge>
            </span>
            <span className="hidden lg:inline-flex">{part.aktif ? <StatusBadge status={part.status} /> : <Badge tone="neutral">Sudah diganti</Badge>}</span>
          </>
        ) : part.aktif ? <StatusBadge status={part.status} /> : <Badge tone="neutral">Sudah diganti</Badge>}
      </div>

      <div className={`min-w-0 px-4 pt-3 ${compact ? "sm:px-3.5" : "sm:px-5 sm:pt-4"} ${denseMobile ? "!px-2.5 !pt-2.5 sm:!px-3.5 lg:!pt-3" : ""}`}>
        {denseMobile ? (
          <div className="mb-1.5 lg:hidden">
            <p className="break-words text-[10px] leading-snug text-muted">Umur pakai</p>
            <p className="mt-0.5 break-words text-xs font-bold leading-snug tabular-nums text-ink">
              {fig ? `${formatHm(fig.used)} / ${fig.spo == null ? "-" : formatHm(fig.spo)} HM` : "Belum dihitung"}
            </p>
            <div className="mt-1 flex min-w-0 items-center justify-between gap-1 text-[10px] text-muted">
              <span className="truncate">{fig ? (fig.kind === "estimasi" ? "Estimasi" : "Aktual") : "Data HM"}</span>
              <span className="shrink-0 font-bold tabular-nums text-ink">{percent == null ? "-" : `${percent.toLocaleString("id-ID")}%`}</span>
            </div>
          </div>
        ) : null}
        <div className={`mb-2 min-w-0 flex-wrap items-start justify-between gap-2 text-xs text-muted ${denseMobile ? "hidden lg:flex" : "flex"}`}>
          {fig ? (
            <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <span className="break-words text-ink tabular-nums">
                Umur pakai {formatHm(fig.used)}
                {fig.spo != null ? ` / ${formatHm(fig.spo)}` : ""} HM
              </span>
              <Badge tone={fig.kind === "estimasi" ? "neutral" : "ok"}>
                {fig.kind === "estimasi" ? "est." : "aktual"}
              </Badge>
              {fig.kind === "estimasi" ? (
                <span className="break-words tabular-nums">
                  dicatat {formatHm(fig.actualUsed)} ({formatDate(fig.actualDate)})
                </span>
              ) : (
                <span className="break-words">per {formatDate(fig.actualDate)}</span>
              )}
            </span>
          ) : (
            <span>Umur pakai belum bisa dihitung</span>
          )}
          <span className="shrink-0 font-semibold tabular-nums">{percent == null ? "Target belum diisi" : `${percent.toLocaleString("id-ID")}%`}</span>
        </div>
        <div className={`${denseMobile ? "h-1.5 lg:h-2" : "h-2"} overflow-hidden rounded-full bg-soft`} aria-hidden="true">
          <div className={`h-full rounded-full ${part.status ? STATUS_FILL_CLASS[part.status] : "bg-steel"}`} style={{ width: `${width}%` }} />
        </div>
        {!compact && part.aktif && part.status && part.status !== "OVERDUE" && part.status !== "URGENT PREPARE" ? <p className="mt-1.5 text-xs text-muted">{MEANING[part.status]}</p> : null}
      </div>

      {denseMobile ? (
        <div className="mx-2.5 mt-2 space-y-1 rounded-lg bg-soft/60 px-2 py-2 text-[10px] leading-snug lg:hidden">
          <div className="flex items-center justify-between gap-1"><span className="text-muted">Sisa HM</span><strong className={`tabular-nums ${((fig ? fig.sisaHm : nums.sisaHm) ?? 0) < 0 ? "text-danger" : "text-ink"}`}>{signedHm(fig ? fig.sisaHm : nums.sisaHm)} <small className="font-normal text-muted">HM</small></strong></div>
          <div className="flex items-center justify-between gap-1"><span className="text-muted">Sisa hari</span><strong className={`tabular-nums ${late ? "text-danger" : "text-ink"}`}>{signedDays(nums.sisaHari)} <small className="font-normal text-muted">hari</small></strong></div>
          <div className="flex items-start justify-between gap-1"><span className="shrink-0 text-muted">Jadwal</span><strong className="break-words text-right text-ink">{days == null ? formatDate(part.tglPlan) : relativeDay(days)}</strong></div>
        </div>
      ) : null}
      <dl className={`mx-3.5 mt-3 grid grid-cols-2 overflow-hidden rounded-xl border border-line bg-soft/60 ${compact ? "sm:mx-3.5" : "sm:mx-5"} [&>*:last-child]:col-span-2 min-[470px]:grid-cols-3 min-[470px]:[&>*:last-child]:col-span-1 ${compact ? "xl:grid-cols-2 xl:[&>*:last-child]:col-span-2 2xl:grid-cols-3 2xl:[&>*:last-child]:col-span-1" : ""} ${denseMobile ? "hidden lg:grid" : ""}`}>
        <Meter label={fig?.kind === "estimasi" ? "Sisa HM (est.)" : "Sisa HM"} value={`${signedHm(fig ? fig.sisaHm : nums.sisaHm)} HM`} danger={((fig ? fig.sisaHm : nums.sisaHm) ?? 0) < 0} />
        <Meter label="Sisa hari" value={`${signedDays(nums.sisaHari)} hari`} danger={late} />
        <Meter label="Jadwal" value={days == null ? formatDate(part.tglPlan) : relativeDay(days)} />
      </dl>

      {denseMobile && part.aktif && (part.status === "OVERDUE" || part.status === "URGENT PREPARE") ? (
        <p className="mx-2.5 mt-2 rounded-lg bg-amber-bg px-2 py-1.5 text-[10px] font-semibold leading-snug text-amber lg:hidden">
          {part.status === "OVERDUE" ? `Lewat ${Math.max(1, -(days ?? 0))} hari` : days == null ? "Segera disiapkan" : `Ganti dalam ${Math.max(0, days)} hari`}
        </p>
      ) : null}
      <div className={denseMobile ? "hidden lg:block" : ""}>
        <DueAlert part={part} days={days} className={compact ? "mx-3.5 mt-2" : undefined} />
      </div>
      {avgCheck?.suspect ? (
        <p className="mx-4 mt-2">
          <Badge
            tone="warning"
            title={`Perkiraan naik ${formatHm(avgCheck.predicted)} HM, hour meter naik ${formatHm(avgCheck.actual)} HM (${formatDate(avgCheck.fromDate)} sampai ${formatDate(avgCheck.toDate)}).`}
          >
            Rata-rata HM/hari unit ini perlu dicek
          </Badge>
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

      <div className="mt-auto h-3" />
      <div className={`grid grid-cols-1 gap-2 border-t border-line p-3 min-[390px]:grid-cols-2 ${compact ? "sm:p-3 xl:grid-cols-1 2xl:grid-cols-2" : "sm:p-4"} ${denseMobile ? "!grid-cols-2 !gap-1 !p-1.5 sm:!p-2.5 lg:!gap-2 lg:!p-3" : ""}`}>
        {isAdmin ? (
          <button
            type="button"
            className={`${btnSecondary} min-w-0 justify-center gap-2 text-center text-[clamp(0.78rem,3vw,0.9rem)] ${denseMobile ? "!gap-1 !px-1 !text-[10px] lg:!px-2 lg:!text-sm" : ""}` }
            aria-haspopup="dialog"
            onClick={() => setEditing(true)}
            disabled={!editRecord}
            title={!editRecord ? "Catatan tidak ditemukan, muat ulang halaman." : undefined}
          >
            <ClipboardPenLine className="h-4 w-4 shrink-0" aria-hidden="true" />
            {denseMobile ? <><span className="lg:hidden">Ubah</span><span className="hidden lg:inline">{part.hmGanti == null ? "Isi angka HM" : "Ubah catatan"}</span></> : part.hmGanti == null ? "Isi angka HM" : "Ubah catatan"}
          </button>
        ) : null}
        <button type="button" className={`${btnSecondary} min-w-0 justify-center gap-2 text-center text-[clamp(0.78rem,3vw,0.9rem)] ${denseMobile ? "!gap-1 !px-1 !text-[10px] lg:!px-2 lg:!text-sm" : ""}`} aria-haspopup="dialog" onClick={() => setOpen(true)}>
          <Info className="h-4 w-4 shrink-0" aria-hidden="true" /> {denseMobile ? <><span className="lg:hidden">Detail</span><span className="hidden lg:inline">Semua indikator</span></> : "Semua indikator"}
        </button>
      </div>
      <Modal
        open={open}
        size="lg"
        title={`${showUnit ? `${part.cn} · ` : ""}${part.komponen}`}
        description={[part.problem, part.section || part.site].filter(Boolean).join(" · ") || undefined}
        onClose={() => setOpen(false)}
      >
        <PartDetailContent part={part} today={today} isAdmin={isAdmin} canEdit={Boolean(editRecord)} onEdit={() => { setOpen(false); setEditing(true); }} />
      </Modal>
      {editing && editRecord ? (
        <EditEvent
          key={editRecord.id}
          event={editRecord}
          components={snapshot.components.map((component) => component.nama)}
          problems={snapshot.problems.map((problem) => problem.nama)}
          today={snapshot.today}
          onClose={() => setEditing(false)}
          onSaved={async () => {
            setEditing(false);
            await router.invalidate();
          }}
        />
      ) : null}
    </article>
  );
}

export function PartDetailContent({ part, today, isAdmin, canEdit = true, onEdit }: { part: PartRow; today: string; isAdmin: boolean; canEdit?: boolean; onEdit: () => void }) {
  return (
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
              ["Mekanik penggantian", part.mechanicName || "Belum dicatat"],
              ["Kategori", part.kategori || "-"],
            ]}
          />
          <FactGroup
            title="Angka HM"
            rows={[
              ["Target", part.spoHm == null ? "-" : `${formatHm(part.spoHm)} HM`],
              ["Tanggal pasang", formatDate(part.tglGanti)],
              ["HM saat pasang", part.hmGanti == null ? "-" : `${formatHm(part.hmGanti)} HM`],
              ["HM terakhir", part.hmTerakhir == null ? "-" : `${formatHm(part.hmTerakhir)} HM`],
              ["Tanggal HM", formatDate(part.tglHm)],
              ["Perkiraan umur", part.estimasi == null ? "-" : `${formatHm(part.estimasi)} HM`],
              ["HM saat ganti", part.hmPlanNext == null ? "-" : `${formatHm(part.hmPlanNext)} HM`],
              ["HM per hari", part.avg == null ? "-" : `${formatAvg(part.avg)} HM/hari`],
              ["Angka dari", formatAvgSource(part.avgSumber)],
            ]}
          />
          <FactGroup
            title="Jadwal"
            rows={[
              ["Dihitung sejak", formatDate(part.tglDasar)],
              ["Jadwal ganti", formatDate(part.tglPlan)],
              ["Masih terpasang", part.aktif ? "Ya" : "Sudah diganti"],
              ["Umur sampai diganti", part.lifetimeRiwayat == null ? "-" : `${formatHm(part.lifetimeRiwayat)} HM`],
              ["Hasil cek", part.cek],
            ]}
          />
          {isAdmin ? (
            <div className="flex min-w-0 flex-wrap items-center gap-2 border-t border-line pt-3">
              {part.aktif ? (
                <Link
                  to="/backlog"
                  search={{unit:part.cn,part:part.komponen,create:1}}
                  className={`${btnSecondary} !min-h-9 min-w-0 flex-1 !gap-1.5 !rounded-lg !px-2.5 !text-xs sm:flex-none sm:!px-3`}
                >
                  <ClipboardPenLine className="!h-3.5 !w-3.5 shrink-0" aria-hidden="true"/>
                  <span className="truncate">Buat Backlog</span>
                </Link>
              ) : null}
              <button
                type="button"
                className={`${btnSecondary} !min-h-9 min-w-0 flex-1 !gap-1.5 !rounded-lg !px-2.5 !text-xs sm:flex-none sm:!px-3`}
                aria-haspopup="dialog"
                disabled={!canEdit}
                onClick={onEdit}
              >
                <ClipboardPenLine className="!h-3.5 !w-3.5 shrink-0" aria-hidden="true"/>
                <span className="truncate">{part.hmGanti == null ? "Isi angka HM" : "Ubah catatan"}</span>
              </button>
            </div>
          ) : null}
        </div>
  );
}

function Meter({ label, value, danger = false }: { label: string; value: string; danger?: boolean }) {
  return (
    <div className="min-w-0 border-l border-line px-3 py-2 first:border-l-0 [&:last-child]:border-t min-[470px]:[&:last-child]:border-t-0">
      <dt className="text-[clamp(0.68rem,2.5vw,0.78rem)] leading-snug text-muted">{label}</dt>
      <dd className={`mt-1 break-words text-[clamp(0.85rem,3vw,1rem)] leading-snug font-semibold tabular-nums ${danger ? "text-danger" : ""}`}>{value}</dd>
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
            <dt className="text-xs text-muted">{label}</dt>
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
