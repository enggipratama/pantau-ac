import { useState } from "react";
import { RowAction } from "@/components/row-action";
import { ChevronRight, ClipboardPenLine, UserRound } from "lucide-react";
import { Link, useRouter } from "@tanstack/react-router";
import { CardActions, Modal, StatusBadge } from "@/components/ui";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/alert";
import { buttonClass } from "@/lib/button-style";
import { useIsAdmin, useSnapshot } from "@/lib/role";
import { EditEvent } from "@/components/edit-event";
import { STATUS_FILL_CLASS } from "@/lib/status-style";
import { cardNumbers, displaySisaHm, hmFigure, signedDays, signedHm, type AvgCheck } from "@/lib/part-display";
import { formatAvg, formatAvgSource, formatDate, formatHm } from "@/lib/format";
import { daysFrom, relativeDay } from "@/lib/insights";
import type { PartRow, StatusName } from "@/lib/engine";


// Ambang Siapkan/Segera bisa diubah per site, jadi arti status tanpa angka bulan.
const MEANING: Record<StatusName, string> = {
  AMAN: "Jadwal ganti masih jauh, belum perlu disiapkan.",
  "PREPARE PART": "Siapkan part-nya, jadwal ganti sudah mendekat.",
  "URGENT PREPARE": "Segera: jadwal sudah dekat, siapkan part-nya.",
  OVERDUE: "Jadwal ganti sudah lewat.",
};

const STATUS_RAIL: Record<StatusName, string> = {
  AMAN: "border-l-s-aman",
  "PREPARE PART": "border-l-s-prepare",
  "URGENT PREPARE": "border-l-s-urgent",
  OVERDUE: "border-l-s-overdue",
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
  const remainingHm = displaySisaHm(part, today);
  const percent = fig ? fig.percent : nums.percent;
  const overTarget = percent != null && percent > 100;
  const hmMundur = part.hmTerakhir != null && part.hmGanti != null && part.tglHm >= part.tglGanti && part.hmTerakhir < part.hmGanti;
  const percentText = hmMundur ? "perlu dicek" : percent == null ? null : `${percent.toLocaleString("id-ID")}%`;
  const late = nums.sisaHari != null && nums.sisaHari < 0;
  const width = percent == null ? 0 : Math.min(100, Math.max(0, percent));

  return (
    <article className={`group relative flex h-auto min-w-0 cursor-pointer flex-col self-start overflow-hidden rounded-2xl border border-l-4 border-line bg-card transition-colors hover:border-steel/50 focus-within:border-steel ${part.aktif && part.status ? STATUS_RAIL[part.status] : "border-l-line"}`}>
      <button type="button" aria-haspopup="dialog" aria-label={`Lihat semua indikator ${part.cn} ${part.komponen}`} onClick={() => setOpen(true)} className="absolute inset-0 z-0 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel" />
      <ChevronRight className="pointer-events-none absolute right-2 top-2 z-[1] size-4 text-muted" aria-hidden="true" />
      <div className="pointer-events-none relative z-[1] min-w-0 p-2.5 pb-0 pr-7 sm:p-3 sm:pb-0 sm:pr-7">
        <div className="flex min-w-0 items-center justify-between gap-2">
          {showUnit ? (
            <Link to="/unit/$cn" params={{ cn: part.cn }} title={part.cn} className="pointer-events-auto relative z-[2] -my-1.5 inline-flex min-h-8 min-w-0 items-center truncate font-mono text-[13px] font-semibold text-steel">
              {part.cn}
            </Link>
          ) : <span aria-hidden="true" />}
          <div className="flex max-w-[45%] shrink-0 justify-end">
            {part.aktif ? <StatusBadge status={part.status} /> : <Badge tone="neutral" title="Sudah diganti"><span className="truncate">Diganti</span></Badge>}
          </div>
        </div>
        <h3 className="mt-1 line-clamp-2 break-words text-[15px] font-semibold leading-snug text-ink" title={part.komponen}>
          {part.komponen}
        </h3>
        <p className="mt-0.5 line-clamp-2 break-words text-xs leading-relaxed text-muted" title={[part.problem, part.section || part.site].filter(Boolean).join(" · ") || "Lokasi belum diisi"}>
          {[part.problem, part.section || part.site].filter(Boolean).join(" · ") || "Lokasi belum diisi"}
        </p>
        {!compact ? <p className="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-muted" title={`Mekanik: ${part.mechanicName || "Belum dicatat"}`}><UserRound className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /><span className="min-w-0 truncate">Mekanik: {part.mechanicName || "Belum dicatat"}</span></p> : null}
      </div>

      <div className="pointer-events-none relative z-[1] min-w-0 px-2.5 pt-1.5 sm:px-3">
        {denseMobile ? (
          <div className="mb-1.5 lg:hidden">
            <p className="truncate text-[11px] leading-snug text-muted">Umur pakai</p>
            <p className="mt-0.5 line-clamp-2 break-words text-xs font-bold leading-snug tabular-nums text-ink">
              {fig ? `${formatHm(fig.used)} / ${fig.spo == null ? "-" : formatHm(fig.spo)} HM` : "Belum dihitung"}
            </p>
            <div className="mt-1 flex min-w-0 items-center justify-between gap-1 text-[11px] text-muted">
              <span className="break-words">{fig ? (fig.kind === "estimasi" ? `Estimasi · data HM ${fig.days.toLocaleString("id-ID")} hari lalu` : "Aktual") : "Data HM"}</span>
              <span className={`shrink-0 font-bold tabular-nums ${overTarget || hmMundur ? "text-danger" : "text-ink"}`}>{percentText ?? "-"}{overTarget ? " lewat target" : ""}</span>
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
              <Badge tone={fig.kind === "estimasi" ? "warning" : "ok"}>
                {fig.kind === "estimasi" ? "est." : "aktual"}
              </Badge>
              {fig.kind === "estimasi" ? (
                <span className="break-words tabular-nums">
                  dicatat {formatHm(fig.actualUsed)} ({formatDate(fig.actualDate)}), data HM {fig.days.toLocaleString("id-ID")} hari lalu
                </span>
              ) : (
                <span className="break-words">per {formatDate(fig.actualDate)}</span>
              )}
            </span>
          ) : (
            <span className="min-w-0 break-words">Umur pakai belum dihitung</span>
          )}
          <span className={`shrink-0 font-semibold tabular-nums ${overTarget || hmMundur ? "text-danger" : ""}`}>{percentText ?? "Belum ada target"}{overTarget ? " lewat target" : ""}</span>
        </div>
        <div className={`${denseMobile ? "h-1.5 lg:h-2" : "h-2"} overflow-hidden rounded-md bg-soft`} aria-hidden="true">
          <div className={`h-full rounded-md ${part.status ? STATUS_FILL_CLASS[part.status] : "bg-steel"}`} style={{ width: `${width}%` }} />
        </div>
        {!compact && part.aktif && part.status && part.status !== "OVERDUE" && part.status !== "URGENT PREPARE" ? <p className="mt-1.5 text-xs text-muted">{MEANING[part.status]}</p> : null}
      </div>

      <div className="pointer-events-none relative z-[1] mx-2.5 mt-1.5 sm:mx-3">
        <p className="text-[11px] font-medium leading-snug text-muted">{fig?.kind === "estimasi" ? "Sisa HM (est.)" : "Sisa HM"}</p>
        <p className={`mt-0.5 text-xl font-bold leading-none tabular-nums sm:text-[22px] ${(remainingHm ?? 0) < 0 ? "text-danger" : "text-ink"}`}>
          {signedHm(remainingHm)} <span className="text-xs font-medium text-muted">HM</span>
        </p>
      </div>
      <dl className="pointer-events-none relative z-[1] mx-3 mt-2 grid grid-cols-3 overflow-hidden rounded-xl border border-line bg-soft/60 sm:mx-3.5">
        <Meter label="Sisa hari" value={signedDays(nums.sisaHari)} danger={late} />
        <Meter label="Jadwal" value={days == null ? formatDate(part.tglPlan) : relativeDay(days)} />
        <Meter label="Umur pakai" value={percentText ?? "-"} danger={overTarget || hmMundur} />
      </dl>

      {denseMobile && part.aktif && (part.status === "OVERDUE" || part.status === "URGENT PREPARE") ? (
        <p className="mx-3 mt-2 lg:hidden">
          <Badge tone={part.status === "OVERDUE" ? "danger" : "warning"}>
            {part.status === "OVERDUE" ? `Lewat ${Math.max(1, -(days ?? 0))} hari` : days == null ? "Segera disiapkan" : `Ganti dalam ${Math.max(0, days)} hari`}
          </Badge>
        </p>
      ) : null}
      <div className={denseMobile ? "hidden lg:block" : ""}>
        <DueAlert part={part} days={days} className="mx-2.5 mt-1.5 sm:mx-3" />
      </div>
      {avgCheck?.suspect ? (
        <p className="mx-2.5 mt-1.5 sm:mx-3">
          <Badge
            tone="warning"
            className="max-w-full whitespace-normal text-left [&>span]:line-clamp-2"
            title={`Perkiraan naik ${formatHm(avgCheck.predicted)} HM, hour meter naik ${formatHm(avgCheck.actual)} HM (${formatDate(avgCheck.fromDate)} sampai ${formatDate(avgCheck.toDate)}).`}
          >
            <span>Rata-rata HM/hari perlu dicek</span>
          </Badge>
        </p>
      ) : null}
      {part.hmGanti == null ? (
        <Alert tone="warning" compact live="off" className="mx-2.5 mt-2 sm:mx-3" title="Angka HM belum diisi">
          Jadwal ganti belum bisa dihitung.
        </Alert>
      ) : null}
      {part.hmGanti != null && part.cek !== "OK" ? (
        <Alert tone="danger" compact live="off" className="mx-2.5 mt-2 sm:mx-3" title="Catatan perlu dicek">
          {part.cek}
        </Alert>
      ) : null}

      
      {isAdmin ? (
        <CardActions className="relative z-[2]">
          <RowAction kind="edit" className="justify-center" aria-haspopup="dialog" onClick={() => setEditing(true)} disabled={!editRecord}
            aria-label={`${part.hmGanti == null ? "Isi angka HM" : "Ubah catatan"} ${part.cn} ${part.komponen}`}
            title={!editRecord ? "Catatan tidak ditemukan, muat ulang halaman." : undefined} />
        </CardActions>
      ) : <div className="h-2" />}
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

export function PartDetailContent({ part, isAdmin, canEdit = true, onEdit }: { part: PartRow; today: string; isAdmin: boolean; canEdit?: boolean; onEdit: () => void }) {
  return (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {part.aktif ? <StatusBadge status={part.status} /> : <Badge tone="neutral" title="Sudah diganti"><span className="truncate">Diganti</span></Badge>}
            {part.aktif && part.status ? <span className="min-w-0 break-words text-xs text-muted">{MEANING[part.status]}</span> : null}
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
            <div className="flex flex-wrap items-stretch justify-end gap-2 border-t border-line pt-2.5 [&>*]:min-w-0 [&>*]:shrink-0 [&_a]:min-h-[44px] [&_a]:w-auto [&_a]:justify-center [&_button]:min-h-[44px] [&_button]:w-auto [&_button]:justify-center md:[&_a]:min-h-[34px] md:[&_button]:min-h-[34px]">
              {part.aktif ? (
                <Link
                  to="/backlog"
                  search={{unit:part.cn,part:part.komponen,create:1}}
                  className={buttonClass("secondary", { size: "sm", className: "min-w-0 gap-1 px-2.5 shadow-none hover:shadow-none" })}
                >
                  <ClipboardPenLine className="!h-3.5 !w-3.5 shrink-0" aria-hidden="true"/>
                  <span className="whitespace-nowrap">Backlog</span>
                </Link>
              ) : null}
              <button
                type="button"
                className={buttonClass("secondary", { size: "sm", className: "min-w-0 gap-1 px-2.5 shadow-none hover:shadow-none" })}
                aria-haspopup="dialog"
                disabled={!canEdit}
                onClick={onEdit}
              >
                <ClipboardPenLine className="!h-3.5 !w-3.5 shrink-0" aria-hidden="true"/>
                <span className="whitespace-nowrap">{part.hmGanti == null ? "Isi HM" : "Ubah"}</span>
              </button>
            </div>
          ) : null}
        </div>
  );
}

function Meter({ label, value, danger = false }: { label: string; value: string; danger?: boolean }) {
  return (
    <div className="min-w-0 border-l border-line px-2 py-1.5 first:border-l-0 sm:px-2.5">
      <dt className="truncate text-[11px] leading-snug text-muted" title={label}>{label}</dt>
      <dd title={value} className={`mt-0.5 line-clamp-2 break-words text-[13px] font-semibold leading-snug tabular-nums ${danger ? "text-danger" : "text-ink"}`}>{value}</dd>
    </div>
  );
}

function FactGroup({ title, rows }: { title: string; rows: [string, string][] }) {
  return (
    <section>
      <h4 className="text-[13px] font-semibold text-ink">{title}</h4>
      <dl className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
        {rows.map(([label, value]) => (
          <div key={label} className="min-w-0 rounded-lg border border-line bg-soft/50 px-2.5 py-1.5">
            <dt className="truncate text-[11px] text-muted" title={label}>{label}</dt>
            <dd title={value} className="line-clamp-2 break-words text-[13px] font-medium leading-snug text-pretty">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Overdue: red with the real days late. Due within a month: orange with days left. */
export function DueAlert({ part, days, className = "mx-2.5 mt-2 sm:mx-3" }: { part: PartRow; days: number | null; className?: string }) {
  if (!part.aktif || days == null || !part.tglPlan) return null;
  if (part.status === "OVERDUE") {
    const late = Math.max(1, -days);
    return (
      <p className={className}>
        <Badge tone="danger" title={`Jadwal ganti ${formatDate(part.tglPlan)} sudah lewat.`}>Lewat {late.toLocaleString("id-ID")} hari</Badge>
        <span className="ml-1.5 text-xs text-muted">jadwal {formatDate(part.tglPlan)}</span>
      </p>
    );
  }
  if (part.status === "URGENT PREPARE") {
    return (
      <p className={className}>
        <Badge tone="warning" title={`Siapkan part sebelum ${formatDate(part.tglPlan)}.`}>{days <= 0 ? "Jatuh tempo hari ini" : `Ganti dalam ${days.toLocaleString("id-ID")} hari`}</Badge>
        <span className="ml-1.5 text-xs text-muted">jadwal {formatDate(part.tglPlan)}</span>
      </p>
    );
  }
  return null;
}
