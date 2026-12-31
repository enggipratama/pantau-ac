import { Checkbox } from "@/components/ui/checkbox";
import { AlertDialog, AlertDialogBody, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/button";
import { buttonClass } from "@/lib/button-style";
import { EmptyState } from "@/components/empty-state";
import { useState } from "react";
import type { MasterChangePreview, MasterImportMode } from "@/lib/master-import-plan";

type ReviewGroup = { label: string; total: number; added: number; updated?: number; duplicate: number };
type ChangePreview = { id: number; cn: string; tanggal: string; hm: number | null; komponen: string; before: string | null; after: string };
export function ImportReviewDialog({
  open, title, fileName, siteName, groups, samples, updates = [], errors, busy,
  reviewing = false, updateMechanics = false, onToggleMechanics, fillHmWork=false, onToggleHmWork, hmWorkUpdates=[], masterMode, onMasterMode, masterChanges = [], sourceSite,
  totalRows, invalidCount=0, validCount=0, parserInvalidCount=0, allowPartial=false, partialSelected=false, onTogglePartial, reviewNotes=[], missingHmCount=0, ackMissingHm=false, onAckMissingHm, onClose, onConfirm,
}: {
  open: boolean;
  title: string;
  fileName: string;
  siteName: string;
  groups: ReviewGroup[];
  samples: string[];
  updates?: ChangePreview[];
  errors: string[];
  busy: boolean;
  reviewing?: boolean;
  updateMechanics?: boolean;
  onToggleMechanics?: (enabled: boolean) => void;
  fillHmWork?: boolean;
  onToggleHmWork?: (enabled:boolean)=>void;
  hmWorkUpdates?: Omit<ChangePreview,"komponen">[];
  masterMode?: MasterImportMode;
  onMasterMode?: (mode: MasterImportMode) => void;
  masterChanges?: MasterChangePreview[];
  sourceSite?: string | null;
  reviewNotes?: string[];
  missingHmCount?: number;
  ackMissingHm?: boolean;
  onAckMissingHm?: (confirmed:boolean)=>void;
  totalRows?: number;
  invalidCount?: number;
  validCount?: number;
  parserInvalidCount?: number;
  allowPartial?: boolean;
  partialSelected?: boolean;
  onTogglePartial?: (enabled:boolean)=>void;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const [changePage, setChangePage] = useState(0);
  const [errorPage,setErrorPage] = useState(0);
  const master = Boolean(onMasterMode);
  const showUpdated = Boolean(onToggleMechanics || onToggleHmWork || master);
  const hmUpdated=groups.find(g=>g.label==="Catat HM")?.updated??0;
  const mechanicUpdated=groups.find(g=>g.label==="Ganti Part")?.updated??0;
  const showRejected = !master && invalidCount>parserInvalidCount;
  const pages = Math.max(1,Math.ceil(masterChanges.length/20));
  const page = Math.min(changePage,pages-1);
  const errorPages=Math.max(1,Math.ceil(errors.length/15));
  const shownErrorPage=Math.min(errorPage,errorPages-1);
  const total = groups.reduce((sum, v) => sum + v.total, 0);
  const added = groups.reduce((sum, v) => sum + v.added, 0);
  const updated = groups.reduce((sum, v) => sum + (v.updated ?? 0), 0);
  const duplicate = groups.reduce((sum, v) => sum + v.duplicate, 0);
  const canImport = !reviewing && !busy && (!errors.length || allowPartial&&partialSelected) && (added + updated) > 0 && (!missingHmCount||ackMissingHm);
  return <AlertDialog open={open} onOpenChange={(next) => { if (!next && !busy) onClose(); }}>
    <AlertDialogContent className="max-h-[min(90dvh,850px)] max-w-xl">
      <AlertDialogHeader>
        <AlertDialogTitle>{title}</AlertDialogTitle>
        <AlertDialogDescription>Berkas: {fileName} · Site tujuan: {siteName}. Belum ada data yang disimpan.</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogBody>
      {onMasterMode ? <div className="rounded-xl border border-line bg-soft/50 p-2.5">
        <label className="flex min-h-9 cursor-pointer items-start gap-2 text-[13px]">
          <Checkbox className="mt-0.5" checked={masterMode === "upsert"} disabled={busy || reviewing}
            onChange={e=>{setChangePage(0);onMasterMode(e.target.checked?"upsert":"add-only");}} />
          <span><strong className="block leading-snug text-ink">Perbarui data yang sudah ada</strong>
            <span className="mt-0.5 block text-xs text-muted">Cocokkan CN/nama. Kolom kosong tidak menimpa data lama.</span></span>
        </label>
        <p className="mt-1 text-xs text-muted">{sourceSite ? `Site file: ${sourceSite}` : "File tanpa identitas site. Pastikan site tujuan benar."}</p>
      </div> : null}
      {onToggleMechanics ? <div className="rounded-xl border border-line bg-soft/50 p-2.5">
        <label className="flex min-h-9 cursor-pointer items-start gap-2 text-[13px]">
          <Checkbox className="mt-0.5" checked={updateMechanics}
            disabled={busy || reviewing} onChange={(e) => onToggleMechanics(e.target.checked)} />
          <span><strong className="block leading-snug text-ink">Perbarui nama mekanik</strong>
            <span className="mt-1 block text-xs leading-relaxed text-muted">Hanya Ganti Part yang cocok unit, tanggal, HM, part, dan jenis pekerjaannya. Nama mekanik kosong di Excel tidak akan menghapus nama lama.</span>
          </span>
        </label>
      </div> : null}
      {onToggleHmWork ? <div className="mt-2 rounded-xl border border-line bg-soft/50 p-2.5">
        <label className="flex min-h-9 cursor-pointer items-start gap-2 text-[13px]">
          <Checkbox className="mt-0.5" checked={fillHmWork} disabled={busy||reviewing} onChange={e=>onToggleHmWork(e.target.checked)} />
          <span><strong className="block leading-snug text-ink">Lengkapi pekerjaan Catat HM</strong>
          <span className="mt-0.5 block text-xs text-muted">Hanya pekerjaan yang kosong pada CN, tanggal, dan HM yang sama. HM, mekanik, note, dan verifikasi PS tidak diubah.</span></span>
        </label>
      </div>:null}
      <div className="detail-card-grid summary-facts-grid summary-facts-grid--wide mt-2 gap-2">
        {[
          { label: "Total baris Excel", value: totalRows??total },
          { label: "Data baru", value: added },
          ...(showUpdated ? [{ label: "Data diubah", value: updated }] : []),
          { label: "Dilewati", value: duplicate },
          ...(!master && invalidCount>0 ? [{label:"Baris bermasalah",value:invalidCount},{label:"Baris valid",value:validCount}] : []),
        ].map((item) => <div key={item.label} className="min-w-0 rounded-xl border border-line bg-soft/50 p-2.5">
          <p className="text-xs text-muted">{item.label}</p>
          <p className="mt-0.5 truncate text-lg font-semibold tabular-nums">{item.value.toLocaleString("id-ID")} <small className="text-xs font-normal text-muted">baris</small></p>
        </div>)}
      </div>
      <p className="mt-1 text-xs text-muted">{parserInvalidCount ? `${parserInvalidCount.toLocaleString("id-ID")} baris tidak terbaca, tidak termasuk tabel di bawah. ` : ""}Semua angka tabel dalam satuan baris Excel.</p>
      <div className="mt-1 min-w-0 overflow-hidden rounded-2xl border border-line bg-card">
        {groups.length ? <div className="min-w-0 overflow-x-auto" role="region" aria-label="Tabel tinjau impor" tabIndex={0}>
        <table className="readable-data-table w-full min-w-[24rem] table-auto text-left text-[13px]">
          <colgroup><col /><col className="w-20" /><col className="w-20" />{showUpdated ? <col className="w-20" /> : null}<col className="w-20" />{showRejected?<col className="w-20"/>:null}</colgroup>
          <thead className="sticky top-0 z-30 bg-soft text-[11px] text-muted"><tr>
            <th scope="col" className="h-10 whitespace-nowrap px-3 py-2 text-left font-semibold">Jenis</th><th scope="col" className="h-10 whitespace-nowrap px-3 py-2 text-right font-semibold" title="Total baris">Total</th>
            <th scope="col" className="h-10 whitespace-nowrap px-3 py-2 text-right font-semibold" title="Baris baru">Baru</th>{showUpdated ? <th scope="col" className="h-10 whitespace-nowrap px-3 py-2 text-right font-semibold" title="Baris diubah">Diubah</th> : null}<th scope="col" className="h-10 whitespace-nowrap px-3 py-2 text-right font-semibold" title="Baris dilewati">Dilewati</th>{showRejected?<th scope="col" className="h-10 whitespace-nowrap px-3 py-2 text-right font-semibold">Ditolak</th>:null}
          </tr></thead>
          <tbody>{groups.map((g) => <tr key={g.label} className="border-t border-line/70 even:bg-soft/50 hover:bg-soft">
            <td className="truncate px-3 py-2 font-medium" title={g.label}>{g.label}</td><td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{g.total.toLocaleString("id-ID")}</td>
            <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{g.added.toLocaleString("id-ID")}</td>{showUpdated ? <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{(g.updated ?? 0).toLocaleString("id-ID")}</td> : null}<td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{g.duplicate.toLocaleString("id-ID")}</td>{showRejected?<td className="whitespace-nowrap px-3 py-2 text-right text-danger tabular-nums">{Math.max(0,g.total-g.added-(g.updated??0)-g.duplicate).toLocaleString("id-ID")}</td>:null}
          </tr>)}</tbody>
          <tfoot><tr className="border-t border-line bg-soft/50 font-bold">
            <td className="truncate px-3 py-2" title="Total semua jenis">Total</td><td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{total.toLocaleString("id-ID")}</td>
            <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{added.toLocaleString("id-ID")}</td>{showUpdated ? <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{updated.toLocaleString("id-ID")}</td> : null}<td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{duplicate.toLocaleString("id-ID")}</td>{showRejected?<td className="whitespace-nowrap px-3 py-2 text-right text-danger tabular-nums">{Math.max(0,total-added-updated-duplicate).toLocaleString("id-ID")}</td>:null}
          </tr></tfoot>
        </table>
        </div> : <EmptyState compact message="0 data terbaca." />}
      </div>
      {reviewing ? <p className="mt-2 text-xs font-medium text-muted" role="status">{master?"Memeriksa data master dengan data server…":"Memeriksa seluruh baris dengan data server…"}</p> : null}
      {masterChanges.length ? <div className="mt-2 rounded-xl border border-line p-2.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <p className="text-[13px] font-semibold">Rincian perubahan ({updated.toLocaleString("id-ID")} data)</p>
          {pages>1?<div className="flex items-center gap-1 text-xs"><Button variant="secondary" size="sm" disabled={page===0} onClick={()=>setChangePage(page-1)}>‹</Button><span>{page+1}/{pages}</span><Button variant="secondary" size="sm" disabled={page>=pages-1} onClick={()=>setChangePage(page+1)}>›</Button></div>:null}
        </div>
        <ul className="mt-1.5 max-h-44 space-y-1.5 overflow-y-auto overscroll-contain text-xs">
          {masterChanges.slice(page*20,page*20+20).map(u=><li key={u.label+":"+u.key} className="min-w-0 border-b border-line pb-1.5 last:border-0">
            <p className="font-semibold break-words">{u.label} · {u.key}</p>
            {u.fields.map(f=><p key={f.label} className="break-words text-muted">{f.label}: {f.before} → <strong className="text-ink">{f.after}</strong></p>)}
          </li>)}
        </ul>
      </div>:null}
      {updates.length ? <div className="mt-2 rounded-xl border border-line p-2.5">
        <p className="line-clamp-2 text-[13px] font-semibold">Contoh pembaruan mekanik ({mechanicUpdated.toLocaleString("id-ID")} data)</p>
        <ul className="mt-2 max-h-32 space-y-2 overflow-y-auto text-xs">
          {updates.map((u) => <li key={u.id} className="break-words border-b border-line/60 pb-2 last:border-0 last:pb-0">
            <span className="block font-medium">{u.cn} · {u.tanggal} · HM {u.hm ?? "-"} · {u.komponen}</span>
            <span className="mt-0.5 block text-muted">{u.before || "(Belum ada)"} → <strong className="text-ink">{u.after}</strong></span>
          </li>)}
        </ul>
      </div> : null}
      {hmWorkUpdates.length ? <div className="mt-2 rounded-xl border border-line p-2.5">
        <p className="text-[13px] font-semibold">Contoh pekerjaan HM dilengkapi ({hmUpdated.toLocaleString("id-ID")} data)</p>
        <ul className="mt-2 max-h-32 space-y-2 overflow-y-auto text-xs">
          {hmWorkUpdates.map(u=><li key={u.id} className="break-words border-b border-line/60 pb-2 last:border-0 last:pb-0">
            <span className="block font-medium">{u.cn} · {u.tanggal} · {u.hm?.toLocaleString("id-ID")} HM</span>
            <span className="mt-0.5 block text-muted">{u.before||"Belum diisi"} → <strong className="text-ink">{u.after}</strong></span>
          </li>)}
        </ul>
      </div>:null}
      {samples.length > 0 && (!master || added > 0 || !masterChanges.length) ? <div className="mt-2 rounded-xl border border-line p-2.5">
        <p className="text-[13px] font-semibold">Contoh data terbaca</p>
        <ul className="mt-1.5 max-h-24 space-y-1 overflow-y-auto text-xs text-muted">
          {samples.slice(0, 8).map((s, i) => <li key={i} className="break-words">{s}</li>)}
        </ul>
      </div> : null}
      {reviewNotes.length>0?<div className="mt-2 rounded-xl border border-line bg-soft/50 p-2.5"><p className="text-[13px] font-semibold">Catatan pratinjau</p><ul className="mt-1.5 max-h-36 list-disc space-y-1 overflow-y-auto pl-4 text-xs text-muted">{reviewNotes.map((note,index)=><li key={index} className="break-words">{note}</li>)}</ul></div>:null}
      {errors.length ? <div className="mt-2 rounded-xl border border-danger bg-danger-bg p-2.5" role="alert">
        <p className="text-xs font-bold text-danger">{invalidCount? `${invalidCount.toLocaleString("id-ID")} baris bermasalah.`:`${errors.length} masalah ditemukan.`} {allowPartial?"Baris bermasalah tidak akan diimpor.":"Tidak ada data yang akan disimpan."}</p>
        <ul className="mt-2 max-h-36 list-disc space-y-1 overflow-y-auto pl-4 text-xs text-danger">
          {errors.slice(shownErrorPage*15,shownErrorPage*15+15).map((s, i) => <li key={i} className="break-words">{s}</li>)}
        </ul>
        {errorPages>1?<div className="mt-1 flex items-center justify-end gap-1 text-xs"><Button variant="secondary" size="sm" disabled={shownErrorPage===0} onClick={()=>setErrorPage(shownErrorPage-1)} aria-label="Masalah sebelumnya">‹</Button><span>{shownErrorPage+1}/{errorPages}</span><Button variant="secondary" size="sm" disabled={shownErrorPage===errorPages-1} onClick={()=>setErrorPage(shownErrorPage+1)} aria-label="Masalah berikutnya">›</Button></div>:null}
        {invalidCount>errors.length?<p className="mt-1 text-xs text-danger">{(invalidCount-errors.length).toLocaleString("id-ID")} masalah lainnya tidak ditampilkan.</p>:null}
      </div> : null}
      {allowPartial && onTogglePartial ? <label className="mt-2 flex min-h-9 items-start gap-2 rounded-xl border border-line bg-card p-2.5 text-[13px]">
        <Checkbox checked={partialSelected} disabled={busy||reviewing} onChange={e=>onTogglePartial(e.target.checked)} className="mt-0.5"/>
        <span><strong className="block leading-snug">Impor hanya {validCount.toLocaleString("id-ID")} baris valid</strong><span className="mt-0.5 block text-xs text-muted">{invalidCount.toLocaleString("id-ID")} baris bermasalah dilewati. Perbaiki dan impor kembali setelahnya.</span></span>
      </label>:null}
      {missingHmCount>0 && onAckMissingHm ? <label className="mt-2 flex min-h-9 items-start gap-2 rounded-xl border border-line bg-soft/50 p-2.5 text-[13px]">
        <Checkbox checked={ackMissingHm} disabled={busy||reviewing} onChange={e=>onAckMissingHm(e.target.checked)} className="mt-0.5"/>
        <span><strong className="block leading-snug">Simpan {missingHmCount.toLocaleString("id-ID")} catatan ganti tanpa HM</strong><span className="mt-0.5 block text-xs text-muted">Riwayat belum lengkap; umur dan jadwal part terkait belum bisa dihitung.</span></span>
      </label>:null}
      {!errors.length && duplicate > 0 ? <p className="mt-2 text-xs text-muted">{duplicate.toLocaleString("id-ID")} {master?"baris dilewati; tidak ada data yang diubah pada baris tersebut.":"data dilewati; tidak dibuat duplikat."}</p> : null}
      {!errors.length && !added && !updated && !reviewing ? <p className="mt-2 text-xs text-muted">{master?"Tidak ada data baru atau perubahan.":"Tidak ada data baru atau perubahan."}</p> : null}
      </AlertDialogBody>
      <DialogFooter className="mt-0">
        <AlertDialogCancel disabled={busy} className={`${buttonClass("secondary")} w-full min-w-0`}>Batal</AlertDialogCancel>
        <Button variant="primary" className="min-h-9 w-full min-w-0 md:min-h-8" disabled={!canImport} loading={busy} loadingText="Mengimpor…" onClick={onConfirm}>
          {allowPartial ? `Impor ${validCount} baris valid` : updated > 0 ? added > 0 ? `Tambah ${added} · Ubah ${updated}` : `Ubah ${updated} data` : `Impor ${added} data`}
        </Button>
      </DialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}
