import { AlertDialog, AlertDialogBody, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/button";
import { buttonClass } from "@/lib/button-style";

type ReviewGroup = { label: string; total: number; added: number; updated?: number; duplicate: number };
type ChangePreview = { id: number; cn: string; tanggal: string; hm: number | null; komponen: string; before: string | null; after: string };
export function ImportReviewDialog({
  open, title, fileName, siteName, groups, samples, updates = [], errors, busy,
  reviewing = false, updateMechanics = false, onToggleMechanics, onClose, onConfirm,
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
  onClose: () => void;
  onConfirm: () => void;
}) {
  const total = groups.reduce((sum, v) => sum + v.total, 0);
  const added = groups.reduce((sum, v) => sum + v.added, 0);
  const updated = groups.reduce((sum, v) => sum + (v.updated ?? 0), 0);
  const duplicate = groups.reduce((sum, v) => sum + v.duplicate, 0);
  const canImport = !reviewing && !busy && !errors.length && (added + updated) > 0;
  return <AlertDialog open={open} onOpenChange={(next) => { if (!next && !busy) onClose(); }}>
    <AlertDialogContent className="max-h-[min(92dvh,850px)] max-w-xl overflow-y-auto">
      <AlertDialogHeader>
        <AlertDialogTitle>{title}</AlertDialogTitle>
        <AlertDialogDescription>Berkas: {fileName} · Site tujuan: {siteName}. Belum ada data yang disimpan.</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogBody>
      {onToggleMechanics ? <div className="rounded-xl border border-line bg-soft/40 p-3">
        <label className="flex min-h-9 cursor-pointer items-start gap-2.5 text-[13px]">
          <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-steel" checked={updateMechanics}
            disabled={busy || reviewing} onChange={(e) => onToggleMechanics(e.target.checked)} />
          <span><strong className="block leading-snug text-ink">Perbarui nama mekanik</strong>
            <span className="mt-1 block text-xs leading-relaxed text-muted">Hanya Ganti Part yang cocok unit, tanggal, HM, part, dan kerusakannya. Nama mekanik kosong di Excel tidak akan menghapus nama lama. Catatan HM tidak diubah.</span>
          </span>
        </label>
      </div> : null}
      <div className={`mt-3 grid grid-cols-2 items-stretch gap-2 ${onToggleMechanics ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}>
        {[
          { label: "Total baris Excel", value: total },
          { label: "Data baru", value: added },
          ...(onToggleMechanics ? [{ label: "Nama mekanik diubah", value: updated }] : []),
          { label: "Baris duplikat", value: duplicate },
        ].map((item) => <div key={item.label} className="min-w-0 rounded-xl border border-line bg-soft/30 p-3">
          <p className="text-xs text-muted">{item.label}</p>
          <p className="mt-0.5 truncate text-lg font-semibold tabular-nums">{item.value.toLocaleString("id-ID")}</p>
        </div>)}
      </div>
      <div className="mt-3 overflow-x-auto rounded-2xl border border-line bg-card">
        <table className="w-full min-w-[340px] text-left text-[13px]">
          <thead className="sticky top-0 z-30 bg-soft text-[11px] text-muted"><tr>
            <th className="h-10 px-3 py-2 text-left text-[11px] font-semibold">Jenis data</th><th className="h-10 px-3 py-2 text-right text-[11px] font-semibold">Total baris</th>
            <th className="h-10 px-3 py-2 text-right text-[11px] font-semibold">Baris baru</th>{onToggleMechanics ? <th className="h-10 px-3 py-2 text-right text-[11px] font-semibold">Baris diubah</th> : null}<th className="h-10 px-3 py-2 text-right text-[11px] font-semibold">Baris duplikat</th>
          </tr></thead>
          <tbody>{groups.map((g) => <tr key={g.label} className="border-t border-line/70 even:bg-soft/30 hover:bg-soft">
            <td className="break-words px-3 py-2 font-medium">{g.label}</td><td className="px-3 py-2 text-right tabular-nums">{g.total}</td>
            <td className="px-3 py-2 text-right tabular-nums">{g.added}</td>{onToggleMechanics ? <td className="px-3 py-2 text-right tabular-nums">{g.updated ?? 0}</td> : null}<td className="px-3 py-2 text-right tabular-nums">{g.duplicate}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {reviewing ? <p className="mt-3 text-xs font-medium text-muted" role="status">Memeriksa seluruh baris dan perubahan nama mekanik dengan data server…</p> : null}
      {updates.length ? <div className="mt-3 rounded-xl border border-line p-3">
        <p className="line-clamp-2 text-[13px] font-semibold">Contoh pembaruan mekanik ({updated.toLocaleString("id-ID")} data)</p>
        <ul className="mt-2 max-h-32 space-y-2 overflow-y-auto text-xs">
          {updates.map((u) => <li key={u.id} className="break-words border-b border-line/60 pb-2 last:border-0 last:pb-0">
            <span className="block font-medium">{u.cn} · {u.tanggal} · HM {u.hm ?? "-"} · {u.komponen}</span>
            <span className="mt-0.5 block text-muted">{u.before || "(Belum ada)"} → <strong className="text-ink">{u.after}</strong></span>
          </li>)}
        </ul>
      </div> : null}
      {samples.length ? <div className="mt-3 rounded-xl border border-line p-3">
        <p className="text-[13px] font-semibold">Contoh data terbaca</p>
        <ul className="mt-1.5 max-h-24 space-y-1 overflow-y-auto text-xs text-muted">
          {samples.slice(0, 8).map((s, i) => <li key={i} className="break-words">{s}</li>)}
        </ul>
      </div> : null}
      {errors.length ? <div className="mt-3 rounded-xl border border-danger bg-danger-bg p-3" role="alert">
        <p className="text-xs font-bold text-danger">{errors.length} masalah ditemukan. Tidak ada data yang akan disimpan.</p>
        <ul className="mt-2 max-h-36 list-disc space-y-1 overflow-y-auto pl-4 text-xs text-danger">
          {errors.slice(0, 15).map((s, i) => <li key={i}>{s}</li>)}
        </ul>
        {errors.length > 15 ? <p className="mt-1 text-xs text-danger">+{errors.length - 15} masalah lainnya.</p> : null}
      </div> : null}
      {!errors.length && duplicate > 0 ? <p className="mt-3 text-xs text-muted">{duplicate.toLocaleString("id-ID")} data tanpa perubahan dilewati; tidak dibuat duplikat.</p> : null}
      {!errors.length && !added && !updated && !reviewing ? <p className="mt-3 text-xs text-muted">Tidak ada data baru atau perubahan nama mekanik untuk disimpan.</p> : null}
      </AlertDialogBody>
      <DialogFooter className="mt-0">
        <AlertDialogCancel disabled={busy} className={`${buttonClass("secondary")} w-full min-w-0`}>Batal</AlertDialogCancel>
        <Button variant="primary" className="min-h-9 w-full min-w-0 md:min-h-8" disabled={!canImport} loading={busy} loadingText="Mengimpor…" onClick={onConfirm}>
          {updated > 0 ? `Impor ${added} · Ubah ${updated}` : `Impor ${added} data`}
        </Button>
      </DialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}
