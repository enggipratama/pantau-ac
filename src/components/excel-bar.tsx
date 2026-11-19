import { useIsAdmin, adminErrorMessage, useSiteKode, useSiteName } from "@/lib/role";
import { ConfirmDialog } from "@/components/confirm-dialog";
import type { ImportRow } from "@/lib/schemas";
import { useRef, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { btnSecondary } from "@/lib/button-style";
import { Alert } from "@/components/alert";
import { showToast } from "@/lib/toast";
import { Button } from "@/components/button";
import { importEvents } from "@/lib/api";
import { downloadWorkbook, downloadActivityTemplate, parseImport } from "@/lib/excel";
import { useBranding } from "@/lib/brand-hooks";
import type { EventRec, PartRow } from "@/lib/engine";

type ImportOutcome =
  | { ok: true; title: string; text: string }
  | { ok: false; title: string; text: string; rows: string[] };

export function ExcelBar({
  parts,
  events,
  today,
  all,
  quiet = false,
  compactRow = false,
  mode = "activity",
}: {
  parts: PartRow[];
  events: EventRec[];
  today: string;
  all?: { parts: PartRow[]; events: EventRec[] };
  quiet?: boolean;
  /** Keep three action buttons aligned on one row in compact Monitoring headers. */
  compactRow?: boolean;
  mode?: "activity" | "monitoring";
  /** Kept for callers; every Excel button is secondary now (DESIGN.md, Tombol). */
  secondary?: boolean;
}) {
  const router = useRouter();
  // Import is admin-only (the server refuses guests too); download is for everyone.
  const isAdmin = useIsAdmin();
  const site = useSiteKode();
  const siteName = useSiteName();
  const brand = useBranding();
  const [pending, setPending] = useState<{ name: string; rows: ImportRow[] } | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<ImportOutcome | null>(null);
  const [busy, setBusy] = useState(false);

  async function download(rows: PartRow[], list: EventRec[]) {
    setMessage(null);
    try {
      await downloadWorkbook(rows, list, today, site, brand.name, mode);
    } catch {
      setMessage("Excel tidak bisa dibuat. Coba lagi.");
    }
  }

  async function onFile(list: FileList | null) {
    const picked = list?.[0];
    if (!picked) return;
    setBusy(true);
    setMessage(null);
    setOutcome(null);
    const name = picked.name;
    try {
      const parsed = await parseImport(await picked.arrayBuffer());
      if (parsed.error || !parsed.rows.length) {
        const text = parsed.error ?? "Tidak ada baris.";
        const rows = parsed.problems ?? [];
        setOutcome({ ok: false, title: `${name} tidak diimpor`, text: rows.length ? `${rows.length.toLocaleString("id-ID")} baris tidak bisa dibaca, jadi tidak ada yang masuk. Perbaiki lalu impor lagi.` : text, rows });
        return;
      }
      // Confirm the target site before anything is saved (rows go to the ACTIVE site only).
      setPending({ name, rows: parsed.rows });
    } catch {
      setOutcome({ ok: false, title: `${name} tidak diimpor`, text: "File tidak bisa dibaca. Periksa filenya lalu impor lagi.", rows: [] });
    } finally {
      setBusy(false);
      if (file.current) file.current.value = "";
    }
  }

  async function runImport(name: string, rows: ImportRow[]) {
    setBusy(true);
    try {
      const result = await importEvents({ data: { site, rows } });
      setPending(null);
      if (result.ok) {
        setOutcome({ ok: true, title: `Impor selesai: ${result.added.toLocaleString("id-ID")} baris masuk ke ${result.site}`, text: `${result.skipped.toLocaleString("id-ID")} baris sudah ada dan dilewati. Dari ${name}.` });
        showToast(`Impor selesai. ${result.added.toLocaleString("id-ID")} baris masuk.`);
        if (result.added > 0) await router.invalidate();
      } else {
        const rows = result.errors ?? [];
        setOutcome({ ok: false, title: `${name} tidak diimpor`, text: rows.length ? `${result.rejected.toLocaleString("id-ID")} baris ditolak, jadi tidak ada yang masuk. Perbaiki lalu impor lagi.` : result.message, rows });
      }
    } catch (err) {
      setPending(null);
      const kind = err instanceof Error ? err.message : "";
      setOutcome({
        ok: false,
        title: kind === "Unauthorized" || kind === "Forbidden" ? "Tidak diimpor" : "Gagal tersimpan, coba lagi",
        text: kind === "Unauthorized" || kind === "Forbidden" ? adminErrorMessage(err) : "File tidak bisa dibaca atau tidak terkirim. Periksa sinyal lalu impor lagi.",
        rows: [],
      });
    } finally {
      setBusy(false);
      if (file.current) file.current.value = "";
    }
  }

  return (
    <div className="min-w-0 space-y-2">
      <ConfirmDialog
        open={pending !== null}
        title={`Impor ke site ${siteName}?`}
        description={pending ? `${pending.rows.length.toLocaleString("id-ID")} baris dari ${pending.name} masuk ke site ${siteName}. Kolom site di file diabaikan.` : ""}
        confirmLabel="Impor"
        tone="primary"
        loadingText="Mengimpor…"
        busy={busy}
        onOpenChange={(open) => !open && setPending(null)}
        onConfirm={() => pending && void runImport(pending.name, pending.rows)}
      />
      <div className={compactRow ? "grid min-w-0 grid-cols-2 gap-1.5 sm:flex sm:flex-nowrap sm:justify-end sm:gap-2" : "grid grid-cols-2 gap-2 sm:flex sm:flex-wrap"}>
        <button type="button" className={`${btnSecondary} ${compactRow ? "min-w-0 px-1.5 text-[11px] sm:px-3 sm:text-sm" : `shrink-0 ${all ? "" : "col-span-2 sm:col-auto"}`}`} onClick={() => void download(parts, events)}>
          {compactRow && all ? <><span className="sm:hidden">Export tampil</span><span className="hidden sm:inline">Export yang tampil</span></> : all ? "Export tampil" : mode === "monitoring" ? "Export laporan" : "Export riwayat"}
        </button>
        {all ? (
          <button type="button" className={`${btnSecondary} ${compactRow ? "min-w-0 px-1.5 text-[11px] sm:px-3 sm:text-sm" : "shrink-0"}`} onClick={() => void download(all.parts, all.events)}>
            {compactRow ? <><span className="sm:hidden">Export semua</span><span className="hidden sm:inline">Export semua laporan</span></> : "Export semua"}
          </button>
        ) : null}
        {mode === "activity" ? <button type="button" className={`${btnSecondary} ${compactRow ? "min-w-0 px-1.5 text-[11px] sm:px-3 sm:text-sm" : "shrink-0"}`}
          onClick={() => void downloadActivityTemplate().catch(() => setMessage("Template Excel tidak bisa dibuat."))}>
          {compactRow ? <><span className="sm:hidden">Template</span><span className="hidden sm:inline">Unduh template</span></> : "Unduh template"}
        </button> : null}
        {mode === "activity" && isAdmin ? (
          <>
            <Button className={compactRow ? "min-w-0 px-1.5 text-[11px] sm:px-3 sm:text-sm" : "col-span-2 shrink-0 sm:col-auto"} loading={busy} loadingText="Mengimpor…" onClick={() => file.current?.click()}>
              Impor Excel
            </Button>
            <input ref={file} type="file" accept=".xlsx,.xls" className="sr-only" onChange={(event) => void onFile(event.target.files)} />
          </>
        ) : null}
      </div>
      {message ? (
        <Alert tone="danger" title="Excel belum terunduh">
          {message}
        </Alert>
      ) : null}
      {outcome ? (
        <Alert tone={outcome.ok ? "success" : "danger"} title={outcome.title}>
          {outcome.text}
          {!outcome.ok && outcome.rows.length ? (
            <ul className="mt-1.5 max-h-48 list-disc space-y-0.5 overflow-y-auto pl-4 text-xs">
              {outcome.rows.map((row) => (
                <li key={row}>{row}</li>
              ))}
            </ul>
          ) : null}
        </Alert>
      ) : null}
      {quiet ? null : (
        <p className="max-w-sm text-xs text-pretty text-muted">
          {mode === "monitoring"
            ? "Laporan monitoring otomatis menghitung sisa HM dan status. Kolom hasil tidak perlu diisi manual."
            : all
            ? "Unduh yang tampil mengikuti saringan. Semua data mencakup seluruh catatan."
            : isAdmin
              ? "Unduh seluruh komponen dan catatan. Impor membaca sheet INPUT."
              : "Unduh seluruh komponen dan catatan."}
        </p>
      )}
    </div>
  );
}
