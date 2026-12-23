import { useState } from "react";
import { ChevronRight, ClipboardPenLine } from "lucide-react";
import { Link, useRouter } from "@tanstack/react-router";
import { Modal, StatusBadge } from "@/components/ui";
import { DialogFooter } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/alert";
import { buttonClass, inlineTouchLinkClass } from "@/lib/button-style";
import { useIsAdmin, useSnapshot } from "@/lib/role";
import { EditEvent } from "@/components/edit-event";
import { STATUS_FILL_CLASS } from "@/lib/status-style";
import { cardNumbers, displaySisaHm, hmFigure, type AvgCheck } from "@/lib/part-display";
import { formatAvg, formatAvgSource, formatDate, formatHm } from "@/lib/format";
import { daysFrom, relativeDay } from "@/lib/insights";
import type { PartRow, StatusName } from "@/lib/engine";


// Label status global memakai batas bulan; arti status mengulang batas itu.
const MEANING: Record<StatusName, string> = {
  AMAN: "Jadwal ganti masih jauh, belum perlu disiapkan.",
  "PREPARE PART": "Jadwal ganti sudah mendekat, mulai siapkan atau pesan part-nya.",
  "URGENT PREPARE": "Jadwal sudah dekat, part harus sudah siap.",
  "CEK HM": "HM lama belum diperbarui. Perbarui HM unit.",
  OVERDUE: "Umur pakai sudah mencapai target HM.",
};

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
  if (value == null) return perkiraan ? "Perkiraan sisa HM belum dihitung" : "Sisa HM aktual belum dihitung";
  if (value < 0) return `${perkiraan ? "Perkiraan lewat target HM" : "Lewat target HM"}: ${formatHm(Math.abs(value))} HM`;
  return `${perkiraan ? "Perkiraan sisa HM" : "Sisa HM aktual"}: ${formatHm(value)} HM`;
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
  const percent = fig ? fig.actualPercent : nums.percent;
  const overTarget = percent != null && percent > 100;
  const estPercent = fig?.estimatedPercent ?? null;
  const estWidth = estPercent == null ? 0 : Math.min(100, Math.max(0, estPercent));
  const hmMundur = part.hmTerakhir != null && part.hmGanti != null && part.tglHm >= part.tglGanti && part.hmTerakhir < part.hmGanti;
  const percentText = hmMundur ? "perlu dicek" : percent == null ? null : `${percent.toLocaleString("id-ID")}%`;
  const late = nums.sisaHari != null && nums.sisaHari < 0;
  const width = percent == null ? 0 : Math.min(100, Math.max(0, percent));

  return (
    <article className={`group relative flex h-full min-w-0 cursor-pointer flex-col overflow-hidden rounded-2xl border border-l-4 border-line bg-card transition-colors hover:border-steel/50 focus-within:border-steel ${part.aktif && part.status ? STATUS_RAIL[part.status] : "border-l-line"}`}>
      <button type="button" aria-haspopup="dialog" aria-label={`Lihat semua indikator ${part.cn} ${displayPartName(part.komponen)}`} onClick={() => setOpen(true)} className="absolute inset-0 z-0 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel" />
      <ChevronRight className="pointer-events-none absolute right-2 top-2 z-[1] size-4 text-muted" aria-hidden="true" />
      <div className="pointer-events-none relative z-[1] min-w-0 p-2.5 pb-0 pr-7 sm:p-3 sm:pb-0 sm:pr-7">
        <div className="flex min-w-0 flex-col items-start gap-1">
          <h3 className="w-full min-w-0 line-clamp-2 hyphens-none text-[15px] font-semibold leading-snug text-ink [overflow-wrap:normal] [word-break:normal]" title={showUnit ? `${part.cn} · ${part.komponen}` : part.komponen}>
            {showUnit ? (
              <Link to="/unit/$cn" params={{ cn: part.cn }} title={part.cn} className={"pointer-events-auto relative z-[2] font-mono text-[13px] font-semibold text-steel "+inlineTouchLinkClass}>
                <span className="whitespace-nowrap">{part.cn}</span>
              </Link>
            ) : null}
            {showUnit ? <span className="text-muted"> · </span> : null}
            {displayPartName(part.komponen)}
          </h3>
          <div className="flex min-w-0 max-w-full justify-start">
            {part.aktif ? <StatusBadge status={part.status} /> : <Badge tone="neutral" title="Sudah diganti"><span className="line-clamp-2 break-words">Sudah diganti</span></Badge>}
          </div>
        </div>
        <p className="mt-0.5 line-clamp-2 hyphens-none text-xs leading-snug text-muted [overflow-wrap:normal] [word-break:normal]" title={[part.problem, part.section || part.site, !compact ? `Mekanik: ${part.mechanicName || "Belum dicatat"}` : ""].filter(Boolean).join(" · ") || "Bagian belum diisi"}>
          {[part.problem, part.section || part.site, !compact ? `Mekanik: ${part.mechanicName || "Belum dicatat"}` : ""].filter(Boolean).join(" · ") || "Bagian belum diisi"}
        </p>
      </div>

      <div className="pointer-events-none relative z-[1] min-w-0 px-2.5 pt-1.5 sm:px-3">
        <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-xs text-muted">
          <span className="min-w-0 break-words" title={fig ? `Terpakai aktual per ${formatDate(fig.actualDate)}${fig.unitHmActual != null ? `, HM unit ${formatHm(fig.unitHmActual)}` : ""}` : undefined}>
            {fig ? (
              <>Terpakai <span className="font-bold tabular-nums text-ink">{formatHm(fig.actualUsed)} HM</span>
              {" · Target "}<span className="font-bold tabular-nums text-ink">{fig.spo == null ? "belum diisi" : `${formatHm(fig.spo)} HM`}</span></>
            ) : "Umur pakai belum dihitung"}
          </span>
          <span className={`shrink-0 font-bold tabular-nums ${overTarget || hmMundur ? "text-danger" : "text-ink"}`} title={percent == null ? undefined : `${fmtNum(percent)}% dari target`}>{percentText == null ? "Belum ada target" : `${percentText} dari target`}{overTarget ? " (lewat)" : ""}</span>
        </div>
        {fig ? (
          <p className={`mt-0.5 text-xs ${fig.days > 7 ? "font-semibold text-danger" : "text-muted"}`}>
            {fig.days > 7
              ? `HM ${fmtNum(fig.days)} hari lalu, perlu diperbarui`
              : fig.days === 0
                ? `HM dicatat hari ini (${formatDate(fig.actualDate)})`
                : `HM ${fmtNum(fig.days)} hari lalu (${formatDate(fig.actualDate)})`}
          </p>
        ) : null}
        <div className="relative mt-1 h-2 overflow-hidden rounded-md bg-soft" aria-hidden="true">
          {estWidth > width ? (
            <div className="absolute inset-y-0 left-0 rounded-md opacity-45" style={{ width: `${estWidth}%`, backgroundImage: "repeating-linear-gradient(45deg, currentColor 0 4px, transparent 4px 8px)" }} />
          ) : null}
          <div className={`relative h-full rounded-md ${part.status ? STATUS_FILL_CLASS[part.status] : "bg-steel"}`} style={{ width: `${width}%` }} />
        </div>
        {fig?.estimatedUsed != null ? (
          <div className="mt-1 flex min-w-0 items-baseline justify-between gap-2 text-xs leading-relaxed text-ink/75">
            <span className="min-w-0 line-clamp-2 break-words" title={`Perkiraan hari ini: aktual ${formatHm(fig.actualUsed)} HM + ${fig.avg == null ? "-" : formatAvg(fig.avg)} HM/hari x ${fig.days.toLocaleString("id-ID")} hari sejak HM terakhir. Bukan angka pasti, perbarui HM unit.`}>
              Umur perkiraan hari ini: <span className="font-semibold tabular-nums text-ink">{formatHm(fig.estimatedUsed)} HM</span>
              <span> · bukan angka pasti</span>
            </span>
            <span className={`shrink-0 font-semibold tabular-nums ${estPercent != null && estPercent > 100 ? "text-danger" : "text-muted"}`}>{estPercent == null ? "" : `${fmtNum(estPercent)}% dari target${estPercent > 100 ? " (perkiraan lewat)" : ""}`}</span>
          </div>
        ) : null}
        {!compact && part.aktif && part.status && part.status !== "OVERDUE" && part.status !== "URGENT PREPARE" ? <p className="mt-1.5 text-xs leading-relaxed text-ink/75">{MEANING[part.status]}</p> : null}
      </div>

      <p className="pointer-events-none relative z-[1] mx-2.5 mt-1.5 break-words text-xs leading-relaxed text-muted sm:mx-3" title={`${sisaText(remainingHm)}${fig?.estimatedSisaHm != null ? ` · ${sisaText(fig.estimatedSisaHm, true)}` : ""} · ${nums.sisaHari == null ? "Sisa hari belum dihitung" : nums.sisaHari < 0 ? `Lewat jadwal: ${Math.abs(nums.sisaHari).toLocaleString("id-ID")} hari` : `Sisa hari: ${nums.sisaHari.toLocaleString("id-ID")} hari`} · Jadwal ${days == null ? formatDate(part.tglPlan) : `${relativeDay(days)} (${formatDate(part.tglPlan)})`}`}>
        <span className={`text-sm font-bold tabular-nums ${(remainingHm ?? 0) < 0 ? "text-danger" : "text-ink"}`}>{sisaText(remainingHm)}</span>
        {fig?.estimatedSisaHm != null ? <>{" · "}<span className={`font-semibold tabular-nums ${fig.estimatedSisaHm < 0 ? "text-danger" : "text-ink"}`}>{sisaText(fig.estimatedSisaHm, true)}</span></> : null}
        {" · "}<span className={`font-semibold tabular-nums ${late ? "text-danger" : "text-ink"}`}>{nums.sisaHari == null ? "Sisa hari belum dihitung" : nums.sisaHari < 0 ? `Lewat jadwal: ${Math.abs(nums.sisaHari).toLocaleString("id-ID")} hari` : `Sisa hari: ${nums.sisaHari.toLocaleString("id-ID")} hari`}</span>
        {" · Jadwal perkiraan "}<span className="font-semibold tabular-nums text-ink">{days == null ? formatDate(part.tglPlan) : `${relativeDay(days)} · ${formatDate(part.tglPlan)}`}</span>
      </p>

      {denseMobile && part.aktif && (part.status === "OVERDUE" || part.status === "URGENT PREPARE") ? (
        <p className="mx-3 mt-2 lg:hidden">
          <Badge tone={part.status === "OVERDUE" ? "danger" : "warning"}>
            {part.status === "OVERDUE" ? `Lewat ${fmtNum(Math.max(1, -(days ?? 0)))} hari` : days == null ? "Tanggal jadwal ganti belum ada" : `Ganti dalam ${fmtNum(Math.max(0, days))} hari`}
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
        <Alert tone="warning" compact live="off" className="mx-2.5 mt-2 sm:mx-3" title="HM saat pasang belum diisi">
          Jadwal ganti belum bisa dihitung.
        </Alert>
      ) : null}
      {part.hmGanti != null && part.cek !== "OK" ? (
        <Alert tone="danger" compact live="off" className="mx-2.5 mt-2 sm:mx-3" title="Data catatan bermasalah">
          {part.cek}
        </Alert>
      ) : null}

      <div className="mt-auto h-2.5 shrink-0" aria-hidden="true" />
      <Modal
        open={open}
        size="lg"
        title={`${showUnit ? `${part.cn} · ` : ""}${displayPartName(part.komponen)}`}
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
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {part.aktif ? <StatusBadge status={part.status} /> : <Badge tone="neutral" title="Sudah diganti"><span className="line-clamp-2 break-words">Sudah diganti</span></Badge>}
            {part.aktif && part.status ? <span className="min-w-0 break-words text-xs leading-relaxed text-ink/75">{MEANING[part.status]}</span> : null}
          </div>
          <FactGroup
            title="Unit"
            rows={[
              ["Model", part.model || "-"],
              ["Tipe alat", part.eqType || "-"],
              ["Lokasi", part.site || "-"],
              ["Bagian", part.section || "-"],
              ["Mekanik penggantian", part.mechanicName || "Belum dicatat"],
              ["Kategori", part.kategori || "-"],
            ]}
          />
          <FactGroup
            title="Angka HM"
            rows={[
              ["Target umur part", part.spoHm == null ? "Belum diisi" : `${formatHm(part.spoHm)} HM`],
              ["Terpakai (aktual)", part.aktual == null ? "-" : `${formatHm(part.aktual)} HM`],
              ["Persen dari target", part.aktual == null || !part.spoHm ? "-" : `${fmtNum(Math.round((part.aktual / part.spoHm) * 100))}%`],
              ["Tanggal pasang", formatDate(part.tglGanti)],
              ["HM saat pasang", part.hmGanti == null ? "-" : `${formatHm(part.hmGanti)} HM`],
              ["HM terakhir", part.hmTerakhir == null ? "-" : `${formatHm(part.hmTerakhir)} HM`],
              ["Tanggal HM", formatDate(part.tglHm)],
              ["Umur HM terakhir", hmFigure(part, today) == null ? "-" : hmFigure(part, today)!.days > 7 ? `HM ${fmtNum(hmFigure(part, today)!.days)} hari lalu, perlu diperbarui` : `HM ${fmtNum(hmFigure(part, today)!.days)} hari lalu`],
              ["Aktual", sisaText(displaySisaHm(part, today))],
              ["Umur perkiraan hari ini", hmFigure(part, today)?.estimatedUsed == null ? "HM masih baru" : `${formatHm(hmFigure(part, today)?.estimatedUsed)} HM`],
              ["Perkiraan", hmFigure(part, today)?.estimatedSisaHm == null ? "Perkiraan sisa HM belum dihitung" : sisaText(hmFigure(part, today)?.estimatedSisaHm ?? null, true)],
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
            <DialogFooter>
              {part.aktif ? (
                <Link
                  to="/backlog"
                  search={{unit:part.cn,part:part.komponen,create:1}}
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
      <dl className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
        {rows.map(([label, value]) => (
          <div key={label} className="min-w-0 rounded-lg bg-soft/60 px-2.5 py-1.5 [&:nth-last-child(1):nth-child(odd)]:col-span-2 sm:[&:nth-last-child(1):nth-child(3n+1)]:col-span-3">
            <dt className="break-words text-[11px] text-muted" title={label}>{label}</dt>
            <dd title={value} className="break-words text-[13px] font-medium leading-snug text-pretty">{value}</dd>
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
        <Badge tone="warning" title={`Segera siapkan part (jadwal ≤1 bulan) sebelum ${formatDate(part.tglPlan)}.`}>{days <= 0 ? "Jadwal ganti hari ini" : `Perkiraan ganti ${days.toLocaleString("id-ID")} hari lagi`}</Badge>
        <span className="ml-1.5 text-xs text-muted">jadwal {formatDate(part.tglPlan)}</span>
      </p>
    );
  }
  return null;
}
