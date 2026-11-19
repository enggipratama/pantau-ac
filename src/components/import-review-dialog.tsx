import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/button";
import { buttonClass } from "@/lib/button-style";

type ReviewGroup = { label: string; total: number; added: number; duplicate: number };
export function ImportReviewDialog({
  open, title, fileName, siteName, groups, samples, errors, busy, reviewing = false, onClose, onConfirm,
}: {
  open: boolean;
  title: string;
  fileName: string;
  siteName: string;
  groups: ReviewGroup[];
  samples: string[];
  errors: string[];
  busy: boolean;
  reviewing?: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const total = groups.reduce((sum, v) => sum + v.total, 0);
  const added = groups.reduce((sum, v) => sum + v.added, 0);
  const duplicate = groups.reduce((sum, v) => sum + v.duplicate, 0);
  const canImport = !reviewing && !busy && !errors.length && added > 0;
  return <AlertDialog open={open} onOpenChange={(next) => { if (!next && !busy) onClose(); }}>
    <AlertDialogContent className="max-w-xl">
      <AlertDialogTitle>{title}</AlertDialogTitle>
      <AlertDialogDescription>File: {fileName} · Site tujuan: {siteName}. Belum ada data yang disimpan.</AlertDialogDescription>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {[
          { label: "Total", value: total },
          { label: "Data baru", value: added },
          { label: "Duplikat", value: duplicate },
        ].map((item) => <div key={item.label} className="rounded-lg border border-line bg-soft/30 p-2.5">
          <p className="text-[11px] text-muted">{item.label}</p>
          <p className="mt-1 text-lg font-bold tabular-nums">{item.value.toLocaleString("id-ID")}</p>
        </div>)}
      </div>
      <div className="mt-3 overflow-x-auto rounded-lg border border-line">
        <table className="w-full min-w-[300px] text-xs">
          <thead className="bg-soft text-left text-muted"><tr>
            <th className="p-2">Jenis data</th><th className="p-2 text-right">Total</th>
            <th className="p-2 text-right">Baru</th><th className="p-2 text-right">Duplikat</th>
          </tr></thead>
          <tbody>{groups.map((g) => <tr key={g.label} className="border-t border-line">
            <td className="p-2 font-medium">{g.label}</td><td className="p-2 text-right">{g.total}</td>
            <td className="p-2 text-right">{g.added}</td><td className="p-2 text-right">{g.duplicate}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {reviewing ? <p className="mt-3 text-xs font-medium text-muted" role="status">Memeriksa seluruh baris dan duplikat dengan data server…</p> : null}
      {samples.length ? <div className="mt-3 rounded-lg border border-line p-3">
        <p className="text-xs font-semibold">Contoh data yang terbaca</p>
        <ul className="mt-1.5 max-h-28 space-y-1 overflow-y-auto text-xs text-muted">
          {samples.slice(0, 8).map((s, i) => <li key={i} className="break-words">{s}</li>)}
        </ul>
      </div> : null}
      {errors.length ? <div className="mt-3 rounded-lg border border-danger bg-danger-bg p-3" role="alert">
        <p className="text-xs font-bold text-danger">{errors.length} masalah ditemukan. Perbaiki file sebelum Import.</p>
        <ul className="mt-2 max-h-36 list-disc space-y-1 overflow-y-auto pl-4 text-xs text-danger">
          {errors.slice(0, 15).map((s, i) => <li key={i}>{s}</li>)}
        </ul>
        {errors.length > 15 ? <p className="mt-1 text-xs text-danger">+{errors.length - 15} masalah lainnya.</p> : null}
      </div> : null}
      {!errors.length && duplicate > 0 ? <p className="mt-3 text-xs text-muted">Data duplikat akan dilewati. Data lama tidak akan ditimpa.</p> : null}
      {!errors.length && !added && !reviewing ? <p className="mt-3 text-xs text-muted">Tidak ada data baru untuk disimpan.</p> : null}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <AlertDialogCancel disabled={busy} className={`${buttonClass("secondary")} min-h-11 w-full`}>Batal</AlertDialogCancel>
        <Button variant="primary" className="min-h-11 w-full" disabled={!canImport} loading={busy} loadingText="Mengimpor…" onClick={onConfirm}>
          Import {added} data
        </Button>
      </div>
    </AlertDialogContent>
  </AlertDialog>;
}
