import { useIsAdmin, adminErrorMessage, useSiteKode, useSiteName } from "@/lib/role";
import { ImportReviewDialog } from "@/components/import-review-dialog";
import type { ImportRow } from "@/lib/schemas";
import { useRef, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { buttonClass } from "@/lib/button-style";
import { Alert } from "@/components/alert";
import { showToast } from "@/lib/toast";
import { Button } from "@/components/button";
import { ExcelDownloadMenu } from "@/components/excel-download-menu";
import { importEvents, previewImportEvents } from "@/lib/api";
import { downloadWorkbook, downloadActivityTemplate, parseImport } from "@/lib/excel";
import { useBranding } from "@/lib/brand-hooks";
import { Download, FileDown, Upload } from "lucide-react";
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
  /** Use a compact vertical action list inside the Monitoring popover. */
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
  const [pending, setPending] = useState<{ name: string; rows: ImportRow[]; errors: string[]; sourceSite?:string; targetSite?:string } | null>(null);
  type Review = {
    groups: { label: string; total: number; added: number; updated: number; duplicate: number }[];
    updates: { id: number; cn: string; tanggal: string; hm: number | null; komponen: string; before: string | null; after: string }[];
    errors: string[];
    canImport: boolean;
  };
  const [serverReview, setServerReview] = useState<Review | null>(null);
  const [updateMechanics, setUpdateMechanics] = useState(true);
  const reviewToken = useRef(0);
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
    setServerReview(null);
    setUpdateMechanics(true);
    const token = ++reviewToken.current;
    const name = picked.name;
    try {
      if (picked.size > 20_000_000) throw new Error("File terlalu besar. Maksimal 20 MB.");
      const parsed = await parseImport(await picked.arrayBuffer());
      // Always open a review, including when Excel validation fails.
      const errors = parsed.problems?.length ? parsed.problems : parsed.error ? [parsed.error] : [];
      if(parsed.sourceSite&&parsed.sourceSite!==site) errors.push(`File berasal dari site ${parsed.sourceSite}, bukan ${site}.`);
      setPending({ name, rows: parsed.rows, errors, sourceSite:parsed.sourceSite,targetSite:site });
      if (!errors.length && parsed.rows.length) {
        try {
          const review = await previewImportEvents({ data: { site, sourceSite:parsed.sourceSite, rows: parsed.rows, updateMechanics: true } });
          if (token === reviewToken.current) setServerReview(review);
        } catch (error) {
          if (token === reviewToken.current) setServerReview({ groups: [], updates: [], errors: [adminErrorMessage(error) || "Review server gagal. Coba kembali."], canImport: false });
        }
      }
    } catch (err) {
      setPending({ name, rows: [], errors: [err instanceof Error && err.message.startsWith("File terlalu besar") ? err.message : "File tidak bisa dibaca. Periksa filenya lalu impor lagi."] });
    } finally {
      setBusy(false);
      if (file.current) file.current.value = "";
    }
  }

  async function reviewMechanicOption(enabled: boolean) {
    if (!pending?.rows.length || pending.errors.length || busy) return;
    setUpdateMechanics(enabled);
    setServerReview(null);
    const token = ++reviewToken.current;
    try {
      const result = await previewImportEvents({ data: { site, sourceSite:pending.sourceSite, rows: pending.rows, updateMechanics: enabled } });
      if (token === reviewToken.current) setServerReview(result);
    } catch(error) {
      if (token === reviewToken.current) setServerReview({
        groups: [], updates: [], errors: [adminErrorMessage(error) || "Review gagal, coba lagi."], canImport: false,
      });
    }
  }

  async function runImport(name: string, rows: ImportRow[]) {
    if (!rows.length || pending?.targetSite!==site) return;
    setBusy(true);
    try {
      const result = await importEvents({ data: { site, sourceSite:pending?.sourceSite, rows, updateMechanics } });
      setPending(null);
      if (result.ok) {
        setServerReview(null);
        setOutcome({ ok: true, title: `Impor selesai di ${result.site}`, text: `${result.added.toLocaleString("id-ID")} aktivitas baru, ${result.updated.toLocaleString("id-ID")} nama mekanik diperbarui, ${result.skipped.toLocaleString("id-ID")} data identik dilewati. File: ${name}.` });
        showToast(`Impor selesai. ${result.added} baru, ${result.updated} mekanik diperbarui.`);
        if (result.added + result.updated > 0) await router.invalidate();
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
    <div className={compactRow ? "min-w-0 max-w-full space-y-1" : "min-w-0 w-full space-y-2 sm:w-auto"}>
      <ImportReviewDialog
        open={pending !== null}
        title="Tinjau Impor"
        fileName={pending?.name ?? ""}
        siteName={siteName}
        groups={serverReview?.groups ?? []}
        updates={serverReview?.updates ?? []}
        updateMechanics={updateMechanics}
        onToggleMechanics={(enabled) => void reviewMechanicOption(enabled)}
        samples={pending?.rows.slice(0, 8).map((e) => `${e.jenis} · ${e.cn} · ${e.tanggal} · HM ${e.hm ?? "-"}${e.komponen ? ` · ${e.komponen}` : ""}`) ?? []}
        errors={[...(pending?.errors ?? []), ...(serverReview?.errors ?? [])]}
        busy={busy}
        reviewing={Boolean(pending?.rows.length) && !pending?.errors.length && serverReview === null}
        onClose={() => { ++reviewToken.current; setPending(null); setServerReview(null); }}
        onConfirm={() => { if (pending && serverReview?.canImport && !busy) void runImport(pending.name, pending.rows); }}
      />
      {compactRow && mode === "monitoring" ? (
        <ExcelDownloadMenu onDownload={() => void download(parts, events)} onDownloadAll={all ? () => void download(all.parts, all.events) : undefined} />
      ) : <div className="grid min-w-0 auto-rows-fr grid-cols-2 items-stretch gap-2 [&>button:last-of-type:nth-of-type(odd)]:col-span-2 sm:[&>button:last-of-type:nth-of-type(odd)]:col-span-auto sm:flex sm:flex-wrap sm:justify-end [&>*]:min-w-0">
        <button type="button" className={buttonClass("secondary", { className: "w-full self-stretch justify-center gap-1 px-1.5 text-center leading-snug shadow-none hover:shadow-none sm:w-auto sm:gap-1.5 sm:whitespace-nowrap sm:px-3" })} aria-label="Unduh Excel yang tampil" onClick={() => void download(parts, events)}>
          <Download className="size-4 shrink-0" aria-hidden="true" />
          {all ? "Unduh hasil filter" : "Unduh Excel"}
        </button>
        {all ? (
          <button type="button" className={buttonClass("secondary", { className: "w-full self-stretch justify-center gap-1 px-1.5 text-center leading-snug shadow-none hover:shadow-none sm:w-auto sm:gap-1.5 sm:whitespace-nowrap sm:px-3" })} aria-label="Unduh semua data site yang dipilih" onClick={() => void download(all.parts, all.events)}>
            <Download className="size-4 shrink-0" aria-hidden="true" />
            Unduh semua data
          </button>
        ) : null}
        {mode === "activity" ? <button type="button" className={buttonClass("secondary", { className: "w-full self-stretch justify-center gap-1 px-1.5 text-center leading-snug shadow-none hover:shadow-none sm:w-auto sm:gap-1.5 sm:whitespace-nowrap sm:px-3" })}
          aria-label="Unduh template Excel" onClick={() => void downloadActivityTemplate().catch(() => setMessage("Template Excel tidak bisa dibuat."))}>
          <FileDown className="size-4 shrink-0" aria-hidden="true" />
          Template Excel
        </button> : null}
        {mode === "activity" && isAdmin ? (
          <>
            <Button className="w-full self-stretch justify-center gap-1 px-1.5 text-center leading-snug sm:w-auto sm:gap-1.5 sm:whitespace-nowrap sm:px-3" loading={busy} loadingText="Mengimpor…" onClick={() => file.current?.click()}>
              <Upload className="size-4 shrink-0" aria-hidden="true" />
              Impor Excel
            </Button>
            <input ref={file} type="file" accept=".xlsx,.xls" aria-label="Pilih file Excel" tabIndex={-1} className="sr-only" onChange={(event) => void onFile(event.target.files)} />
          </>
        ) : null}
      </div>}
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
        <p className="max-w-sm break-words text-xs leading-relaxed text-pretty text-muted">
          {mode === "monitoring"
            ? "Laporan monitoring otomatis menghitung sisa HM dan status. Kolom hasil tidak perlu diisi manual."
            : all
            ? "Unduh hasil filter mengikuti filter. Unduh semua data mencakup seluruh catatan site yang dipilih."
            : isAdmin
              ? "Unduhan berisi riwayat aktivitas. Nama mekanik dapat diubah pada file unduhan lalu diimpor kembali."
              : "Unduhan berisi riwayat aktivitas."}
        </p>
      )}
    </div>
  );
}
