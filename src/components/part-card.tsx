import { popupFactWide } from "@/lib/popup-facts";
import { syncAfterMutation } from "@/lib/mutation-sync";
import { PartChangeStamp } from "@/components/part-change-stamp";
import { missingPartDataText, partDataAction, absolutePartTarget, partPlanRateText, compactPlanRate, partTargetDateLabel } from "@/lib/part-data-label";
import { useState } from "react";
import { ChevronRight, ClipboardPenLine } from "lucide-react";
import { Link, useRouter } from "@tanstack/react-router";
import { Modal, StatusBadge } from "@/components/ui";
import { DialogFooter } from "@/components/ui/dialog";
import { Badge, BadgeGroup } from "@/components/ui/badge";
import { Alert } from "@/components/alert";
import { buttonClass } from "@/lib/button-style";
import { useIsAdmin, useSnapshot } from "@/lib/role";
import { EditEvent } from "@/components/edit-event";
import { cardNumbers, displaySisaHm, hmFigure, STALE_HM_DAYS, type AvgCheck } from "@/lib/part-display";
import { formatDate, formatHm } from "@/lib/format";
import { daysFrom, relativeDay } from "@/lib/insights";
import type { PartRow, StatusName } from "@/lib/engine";



const STATUS_RAIL: Record<StatusName, string> = {
  AMAN: "border-l-s-aman",
  "PREPARE PART": "border-l-s-prepare",
  "URGENT PREPARE": "border-l-s-urgent",
  "CEK HM": "border-l-s-cekhm",
  OVERDUE: "border-l-s-overdue",
};

/** Sisa negatif dibaca sebagai lewat target, bukan angka minus. */
/** Arti dulu, angka sesudahnya: label menyebut aktual atau perkiraan sebelum nilai HM. */
function sisaText(value: number | null, perkiraan = false): string {
  if (value == null) return perkiraan ? "Estimasi sisa HM belum ada" : "Sisa HM belum tersedia";
  if (value < 0) return `${perkiraan ? "Estimasi melewati target" : "Aktual melewati target"}: ${formatHm(Math.abs(value))} HM`;
  return `${perkiraan ? "Estimasi sisa" : "Sisa aktual"}: ${formatHm(value)} HM`;
}
const fmtNum = (value: number) => value.toLocaleString("id-ID");

const KEEP_UPPER = new Set(["AC", "DC", "HM", "ECU", "LED", "UV", "PO", "PS", "SPO", "CN", "NRP", "PIC", "TXV", "VVT", "EGR", "DPF", "SCR", "ABS", "SRS", "CVT", "PCM", "TCM", "BCM", "HID", "DRL", "PTO", "RPM"]);
/**
 * Nama part di data sering KAPITAL SEMUA dan sulit dibaca di kartu padat.
 * Tampilan saja yang diubah (data asli tetap): kata kapital semua menjadi
 * Title Case, kecuali singkatan dikenal dan token berisi angka/simbol
 * (kode unit, part number, ukuran seperti R134A atau 1/2 tetap apa adanya).
 * Nama yang sudah bercampur huruf besar-kecil tidak disentuh.
 */
export function displayPartName(name: string): string {
  const letters = name.replace(/[^A-Za-z]/g, "");
  if (!letters || letters !== letters.toUpperCase()) return name;
  return name.replace(/[A-Za-z]+(?:'[A-Za-z]+)?/g, (word) => {
    if (KEEP_UPPER.has(word) || word.length <= 2) return word;
    return word.charAt(0) + word.slice(1).toLowerCase();
  });
}

export function PartCard({ part, today, showUnit = true, avgCheck = null, compact = false }: { part: PartRow; today: string; showUnit?: boolean; avgCheck?: AvgCheck | null; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const isAdmin = useIsAdmin();
  const snapshot = useSnapshot();
  const router = useRouter();
  const unitActive = snapshot.units.some(unit=>unit.cn===part.cn&&unit.status==="Aktif");
  const editRecord = snapshot.events.find((event) => event.id === part.id);
  const days = part.tglPlan ? daysFrom(today, part.tglPlan) : null;
  const nums = cardNumbers(part, today);
  const fig = hmFigure(part, today);
  const remainingHm = displaySisaHm(part, today);
  const percent = fig ? fig.actualPercent : nums.percent;
  const overTarget = percent != null && percent > 100;
  const estPercent = fig?.estimatedPercent ?? null;
  const hmMundur = Boolean(part.hmQualityIssue) || (part.hmTerakhir != null && part.hmGanti != null && part.tglHm >= part.tglGanti && part.hmTerakhir < part.hmGanti);
  const late = nums.sisaHari != null && nums.sisaHari < 0;
  const width = percent == null ? 0 : Math.min(100, Math.max(0, percent));

  return (
    <article data-preview="true" data-card-kind={part.aktif?"active-part":"history-part"} className={`group relative flex h-auto min-w-0 max-w-full cursor-pointer flex-col overflow-hidden rounded-2xl border border-l-4 border-line bg-card pb-2.5 transition-colors sm:pb-3 hover:border-steel/50 focus-within:border-steel ${part.aktif && unitActive && part.status ? STATUS_RAIL[part.status] : "border-l-line"}`}>
      <button type="button" aria-haspopup="dialog" aria-label={`Lihat semua indikator ${part.cn} ${displayPartName(part.komponen)}`} onClick={() => setOpen(true)} className="absolute inset-0 z-0 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel" />
      <ChevronRight className="pointer-events-none absolute right-2 top-2 z-[1] size-4 text-muted" aria-hidden="true" />
      <div className="pointer-events-none relative z-[1] part-preview-summary min-w-0 p-2.5 pb-0 pr-7 sm:p-3 sm:pb-0 sm:pr-7">
        <div className="flex min-w-0 flex-col items-start gap-1">
          <div className="w-full min-w-0">
            {showUnit ? <Link to="/unit/$cn" params={{cn:part.cn}} title={part.cn} className="pointer-events-auto relative z-[2] inline-flex min-h-6 w-fit max-w-full items-center font-mono text-[13px] font-semibold leading-snug text-steel hover:underline"><span className="block truncate">{part.cn}</span></Link>:null}
            <h3 className="w-full min-w-0 truncate text-[15px] font-semibold leading-snug text-ink" title={part.komponen}>{displayPartName(part.komponen)}</h3>
          </div>
          <div className="flex min-w-0 max-w-full justify-start">
            {part.aktif && !unitActive ? <Badge tone="history" title="Part terakhir tercatat pada unit nonaktif">Unit nonaktif</Badge> : part.aktif ? <StatusBadge status={part.status} reason={part.hmQualityIssue || (part.status==null?missingPartDataText(part):undefined)} /> : <Badge tone={part.ket==="Tanggal perlu dicek"?"warning":"history"} title={part.ket}><span className="line-clamp-2 break-words">{part.ket==="Tanggal perlu dicek"?part.ket:"Sudah diganti"}</span></Badge>}
          </div>
        </div>
        <p className="mt-0.5 truncate text-xs leading-snug text-muted [overflow-wrap:anywhere] [word-break:normal]" title={[part.section?.trim() || "Section belum diisi", part.problem, !compact ? `Mekanik: ${part.mechanicName || "Belum dicatat"}` : ""].filter(Boolean).join(" · ") || "Section belum diisi"}>
          {[part.section?.trim() || "Section belum diisi", part.problem, !compact ? `Mekanik: ${part.mechanicName || "Belum dicatat"}` : ""].filter(Boolean).join(" · ") || "Section belum diisi"}
        </p>
        <PartChangeStamp part={part} className="mt-1"/>
      </div>

      {part.aktif && unitActive ? <div className="pointer-events-none relative z-[1] min-w-0 space-y-1 px-2.5 pt-1.5 sm:px-3">
        <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-xs text-muted">
          <span className="min-w-0 break-words">
            Umur | Aktual <span className="font-bold tabular-nums text-ink">{fig && !hmMundur ? `${formatHm(fig.actualUsed)} HM` : "—"}</span>
          </span>
          <span className={`font-semibold tabular-nums ${overTarget || hmMundur ? "text-danger" : "text-ink"}`}>
            {hmMundur ? "HM tidak valid" : percent == null ? "" : `${fmtNum(percent)}% dari target`}
          </span>
        </div>
        {percent != null && !hmMundur ? (
          <div className="mt-1 h-2 overflow-hidden rounded-md bg-soft" role="img" aria-label={`Umur aktual ${fmtNum(percent)}% dari target HM`}>
            <div className={`h-full rounded-md ${overTarget ? "bg-danger" : "bg-steel"}`} style={{ width: `${width}%` }} />
          </div>
        ) : null}
        <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-xs text-muted">
          <span>Target umur <strong className="tabular-nums text-ink">{part.spoHm == null || part.spoHm<=0 ? "belum diisi" : `${formatHm(part.spoHm)} HM`}</strong></span>
          <span className={`font-semibold tabular-nums ${(remainingHm ?? 0)<0?"text-danger":"text-ink"}`}>{hmMundur?"Cek data HM":sisaText(remainingHm)}</span>
        </div>
        <p className="text-xs text-muted">Target HM ganti | <strong className="tabular-nums text-ink">{absolutePartTarget(part)==null?"Belum tersedia":formatHm(absolutePartTarget(part))+" HM"}</strong></p>
        <p className="break-words text-xs text-muted" title={partPlanRateText(part)}>Acuan | {compactPlanRate(part)}</p>
        <p className={`text-xs ${(fig?.days??0)>STALE_HM_DAYS ? "font-semibold text-danger" : "text-muted"}`}>
          HM terakhir | {part.hmTerakhir==null?"—":formatHm(part.hmTerakhir)+" HM"} · {part.hmTerakhir==null?"Belum dicatat":formatDate(part.tglHm)}{fig&&fig.days>STALE_HM_DAYS ? ` · ${fmtNum(fig.days)} hari lalu` : ""}
        </p>
        {fig?.estimatedUsed != null && !hmMundur ? (
          <div className="rounded-lg bg-soft/50 px-2 py-1.5 text-xs leading-snug" title="Estimasi, bukan HM aktual">
            <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
              <span className="text-muted">Umur | Estimasi <strong className="tabular-nums text-ink">{formatHm(fig.estimatedUsed)} HM</strong></span>
              {estPercent != null ? <strong className={`tabular-nums ${estPercent>100?"text-danger":"text-ink"}`}>{fmtNum(estPercent)}% dari target</strong> : null}
            </div>
            {fig.estimatedSisaHm != null ? <p className={`mt-0.5 font-semibold tabular-nums ${fig.estimatedSisaHm<0?"text-danger":"text-muted"}`}>{sisaText(fig.estimatedSisaHm,true)}</p> : null}
          </div>
        ) : null}
        {part.aktif ? <p className="text-xs text-muted">{partTargetDateLabel(part)}: <strong className={`tabular-nums ${late?"text-danger":"text-ink"}`}>{days == null ? "Belum tersedia" : `${formatDate(part.tglPlan)} · ${relativeDay(days)}`}</strong></p> : null}
      </div> : part.aktif ? <div className="pointer-events-none relative z-[1] px-2.5 pt-1.5 text-xs text-muted sm:px-3">Part terakhir tercatat · tidak termasuk kebutuhan aktif</div> : <div className="pointer-events-none relative z-[1] px-2.5 pt-1.5 text-xs text-muted sm:px-3">Umur pakai | <strong className="text-ink">{part.lifetimeRiwayat == null ? "HM penggantian belum lengkap atau tidak valid" : `${formatHm(part.lifetimeRiwayat)} HM`}</strong></div>}

      {(unitActive && part.aktif && (avgCheck?.suspect || (part.status!=null&&!part.tglPlan)) || (part.hmGanti!=null&&part.cek!=="OK")) ? (
        <BadgeGroup className="part-preview-alerts mx-2.5 mt-1.5 sm:mx-3">
          {unitActive&&part.aktif&&avgCheck?.suspect?<Badge tone="warning" title={`Perkiraan naik ${formatHm(avgCheck.predicted)} HM, hour meter naik ${formatHm(avgCheck.actual)} HM (${formatDate(avgCheck.fromDate)} sampai ${formatDate(avgCheck.toDate)}).`}>Cek rata-rata HM/hari</Badge>:null}
          {unitActive&&part.aktif&&part.status!=null&&!part.tglPlan?<Badge tone="warning" title={partDataAction(part)}>{part.hmQualityIssue?"HM perlu dicek":"Jadwal belum lengkap"}</Badge>:null}
          {part.hmGanti!=null&&part.cek!=="OK"?<Badge tone="danger" title={part.cek}>Catatan perlu dicek</Badge>:null}
        </BadgeGroup>
      ) : null}

      
      <Modal
        open={open}
        size="lg"
        title={`${showUnit ? `${part.cn} · ` : ""}${displayPartName(part.komponen)}`}
        description={[part.problem, part.section?.trim() || "Section belum diisi"].filter(Boolean).join(" · ") || undefined}
        onClose={() => setOpen(false)}
      >
        <PartDetailContent part={part} today={today} avgCheck={avgCheck} isAdmin={isAdmin} canEdit={Boolean(editRecord)} onEdit={() => { setOpen(false); setEditing(true); }} />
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
            return syncAfterMutation(router);
          }}
        />
      ) : null}
    </article>
  );
}

export function PartDetailContent({ part, today, avgCheck, isAdmin, canEdit = true, onEdit }: { part: PartRow; today: string; avgCheck?:AvgCheck|null; isAdmin: boolean; canEdit?: boolean; onEdit: () => void }) {
  const figure = hmFigure(part, today);
  const unitActive = useSnapshot().units.some(unit=>unit.cn===part.cn&&unit.status==="Aktif");
  return (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {part.aktif && !unitActive ? <Badge tone="history" title="Part terakhir tercatat pada unit nonaktif">Unit nonaktif</Badge> : part.aktif ? <StatusBadge status={part.status} reason={part.hmQualityIssue || (part.status==null?missingPartDataText(part):undefined)} /> : <Badge tone={part.ket==="Tanggal perlu dicek"?"warning":"history"} title={part.ket}><span className="line-clamp-2 break-words">{part.ket==="Tanggal perlu dicek"?part.ket:"Sudah diganti"}</span></Badge>}
          </div>
          {part.aktif && unitActive && (part.status == null || !part.tglPlan) ? <Alert tone="warning" compact title={part.hmQualityIssue?"HM perlu dicek":"Jadwal belum lengkap"}>{missingPartDataText(part)}. {partDataAction(part)}.</Alert> : null}
          {unitActive&&part.aktif&&avgCheck?.suspect?<Alert tone="warning" compact title="Cek rata-rata HM/hari">Perkiraan naik {formatHm(avgCheck.predicted)} HM, hour meter naik {formatHm(avgCheck.actual)} HM ({formatDate(avgCheck.fromDate)} sampai {formatDate(avgCheck.toDate)}).</Alert>:null}
          {part.hmGanti!=null&&part.cek!=="OK"?<Alert tone="danger" compact title="Data catatan bermasalah">{part.cek}</Alert>:null}
          <FactGroup
            title="Unit"
            rows={[
              ["Model", part.model || "-"],
              ["Tipe alat", part.eqType || "-"],
              ["Lokasi", part.site || "-"],
              ["Section", part.section || "-"],
              ["Status unit",unitActive?"Aktif":"Nonaktif / tidak tersedia"],
              ["Mekanik penggantian", part.mechanicName || "Belum dicatat"],
              ["Kategori", part.kategori || "-"],
            ]}
          />
          {part.aktif && unitActive ? <>
          <FactGroup
            title="Angka HM"
            rows={[
              ["Target umur part", part.spoHm == null || part.spoHm <= 0 ? "Belum diisi" : `${formatHm(part.spoHm)} HM`],
              ["Terpakai (aktual)", part.aktual == null ? "-" : `${formatHm(part.aktual)} HM`],
              ["Umur aktual (% target)", part.aktual == null || !part.spoHm ? "-" : `${fmtNum(Math.round((part.aktual / part.spoHm) * 100))}%`],
              ["Tanggal pasang", formatDate(part.tglGanti)],
              ["HM saat pasang", part.hmGanti == null ? "Belum diisi" : `${formatHm(part.hmGanti)} HM`],
              [part.hmQualityIssue?"HM terakhir | Perlu cek":"HM terakhir", part.hmTerakhir == null ? "Belum dicatat" : `${formatHm(part.hmTerakhir)} HM`],
              ["Tanggal HM terakhir", part.hmTerakhir == null ? "Belum dicatat" : formatDate(part.tglHm)],
              ["Usia catatan HM", hmFigure(part, today) == null ? "-" : hmFigure(part, today)!.days > 7 ? `HM ${fmtNum(hmFigure(part, today)!.days)} hari lalu, perlu diperbarui` : `HM ${fmtNum(hmFigure(part, today)!.days)} hari lalu`],
              ["Sisa HM | Aktual", sisaText(displaySisaHm(part, today))],
              ["Umur | Estimasi", figure?.estimatedUsed == null ? (figure == null ? (part.hmGanti==null?"HM saat ganti belum ada":"HM terbaru perlu dicek") : figure.days <= STALE_HM_DAYS ? "HM aktual masih baru" : "HM/hari belum tersedia") : `${formatHm(figure.estimatedUsed)} HM`],
              ["Sisa HM | Estimasi", figure?.estimatedSisaHm == null ? (figure?.estimatedUsed != null ? "Target umur belum diisi" : "Tidak ada estimasi umur") : sisaText(figure.estimatedSisaHm, true)],
              ["Target HM ganti", absolutePartTarget(part)==null?"Belum tersedia":formatHm(absolutePartTarget(part))+" HM"],
              ["HM/hari | Acuan", partPlanRateText(part)],
            ]}
          />
          <FactGroup
            title="Jadwal"
            rows={[
              ["Tanggal dasar perhitungan", part.hmQualityIssue ? "HM perlu dicek" : part.hmGanti == null ? "HM ganti belum diisi" : formatDate(part.tglDasar)],
              [partTargetDateLabel(part), part.tglPlan ? formatDate(part.tglPlan) : part.aktif ? "Jadwal belum lengkap" : "Sudah diganti"],
              ["Masih terpasang", part.aktif ? "Ya" : "Sudah diganti"],
              ["Pemeriksaan data", part.cek === "OK" ? "Tidak ada temuan" : part.cek],
            ]}
          />
          </> : part.aktif ? <FactGroup title="Part terakhir tercatat" rows={[["Tanggal pasang",formatDate(part.tglGanti)],["HM saat pasang",part.hmGanti==null?"Belum diisi":formatHm(part.hmGanti)+" HM"],["HM terakhir tercatat",part.hmTerakhir==null?"Belum dicatat":formatHm(part.hmTerakhir)+" HM"],["Tanggal HM",part.hmTerakhir==null?"Belum dicatat":formatDate(part.tglHm)],["Keterangan","Tidak termasuk kebutuhan aktif"]]}/> : <FactGroup title="Riwayat part" rows={[["Tanggal pasang",formatDate(part.tglGanti)],["HM saat pasang",part.hmGanti==null?"Belum diisi":`${formatHm(part.hmGanti)} HM`],["Tanggal diganti lagi",part.lifetimeReplacementDate?formatDate(part.lifetimeReplacementDate):"Belum tersedia"],["HM diganti lagi",part.lifetimeReplacementHm==null?"Belum tersedia":formatHm(part.lifetimeReplacementHm)+" HM"],["Umur sampai diganti",part.lifetimeRiwayat==null?(part.lifetimeIssue||(part.ket==="Tanggal perlu dicek"?part.ket:"HM penggantian belum lengkap atau tidak valid")):`${formatHm(part.lifetimeRiwayat)} HM`],["Pemeriksaan data",part.lifetimeIssue|| (part.cek==="OK"?"Tidak ada temuan":part.cek)]]}/>}
          {isAdmin ? (
            <DialogFooter>
              {part.aktif && unitActive ? (
                <Link
                  to="/backlog"
                  search={{unit:part.cn,part:part.komponen,create:1,section:undefined}}
                  className={buttonClass("secondary", { size: "sm", className: "min-w-0 gap-1 px-2.5 shadow-none hover:shadow-none" })}
                >
                  <ClipboardPenLine className="!h-3.5 !w-3.5 shrink-0" aria-hidden="true"/>
                  <span>Backlog</span>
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
                <span>{part.hmGanti == null ? "Isi HM" : "Ubah"}</span>
              </button>
            </DialogFooter>
          ) : null}
        </div>
  );
}

function FactGroup({ title, rows }: { title: string; rows: [string, string][] }) {
  return (
    <section>
      <h4 className="text-[13px] font-semibold text-ink">{title}</h4>
      <dl className="detail-card-grid summary-facts-grid mt-1.5 gap-1.5">
        {rows.map(([label, value]) => (
          <div key={label} data-popup-wide={popupFactWide(label, value) || undefined} className="fact-tile">
            <dt title={label}>{label}</dt>
            <dd className="detail-value" title={value} tabIndex={value.length>60?0:undefined}>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
