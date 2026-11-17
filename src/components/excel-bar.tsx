import { useIsAdmin, adminErrorMessage } from "@/lib/role";
import { useRef, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { btnPrimary, btnSecondary } from "@/components/ui";
import { importEvents } from "@/lib/api";
import { downloadWorkbook, parseImport } from "@/lib/excel";
import type { EventRec, PartRow } from "@/lib/engine";

export function ExcelBar({
  parts,
  events,
  today,
  all,
  quiet = false,
  secondary = false,
}: {
  parts: PartRow[];
  events: EventRec[];
  today: string;
  all?: { parts: PartRow[]; events: EventRec[] };
  quiet?: boolean;
  /** All buttons secondary (used on Catat, where Simpan is the main action). */
  secondary?: boolean;
}) {
  const router = useRouter();
  // Import is admin-only (the server refuses guests too); download is for everyone.
  const isAdmin = useIsAdmin();
  const file = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function download(rows: PartRow[], list: EventRec[]) {
    setMessage(null);
    try {
      await downloadWorkbook(rows, list, today);
    } catch {
      setMessage("Excel tidak bisa dibuat. Coba lagi.");
    }
  }

  async function onFile(list: FileList | null) {
    const picked = list?.[0];
    if (!picked) return;
    setBusy(true);
    setMessage(null);
    try {
      const parsed = await parseImport(await picked.arrayBuffer());
      if (parsed.error || !parsed.rows.length) {
        setMessage(parsed.error ?? "Tidak ada baris.");
        return;
      }
      const result = await importEvents({ data: { rows: parsed.rows } });
      setMessage(result.message);
      if (result.ok && result.added > 0) await router.invalidate();
    } catch (err) {
      const kind = err instanceof Error ? err.message : "";
      setMessage(kind === "Unauthorized" || kind === "Forbidden" ? adminErrorMessage(err) : "File tidak bisa dibaca atau tidak bisa dikirim.");
    } finally {
      setBusy(false);
      if (file.current) file.current.value = "";
    }
  }

  return (
    <div className="space-y-2">
      <div className={`flex gap-2 ${quiet ? "nav-scroll overflow-x-auto" : "flex-wrap"}`}>
        <button type="button" className={`${secondary ? btnSecondary : btnPrimary} shrink-0`} onClick={() => void download(parts, events)}>
          {all ? "Unduh yang tampil" : "Unduh Excel"}
        </button>
        {all ? (
          <button type="button" className={`${btnSecondary} shrink-0`} onClick={() => void download(all.parts, all.events)}>
            Unduh semua data
          </button>
        ) : null}
        {isAdmin ? (
          <>
            <button type="button" className={`${btnSecondary} shrink-0`} disabled={busy} onClick={() => file.current?.click()}>
              {busy ? "Mengimpor…" : "Impor Excel"}
            </button>
            <input ref={file} type="file" accept=".xlsx,.xls" className="sr-only" onChange={(event) => void onFile(event.target.files)} />
          </>
        ) : null}
      </div>
      {message ? <p className="text-sm text-pretty">{message}</p> : null}
      {quiet ? null : (
        <p className="max-w-sm text-xs text-pretty text-muted">
          {all
            ? "Unduh yang tampil mengikuti saringan. Semua data mencakup seluruh catatan."
            : isAdmin
              ? "Unduh seluruh komponen dan catatan. Impor membaca sheet INPUT."
              : "Unduh seluruh komponen dan catatan."}
        </p>
      )}
    </div>
  );
}
