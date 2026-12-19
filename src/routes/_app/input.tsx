import { MechanicPicker } from "@/components/mechanic-picker";
import { ClipboardPenLine as PageIcon, Info, CircleAlert, Plus, Search, ChevronDown, FileSpreadsheet, Trash2 } from "lucide-react";
import { RowAction } from "@/components/row-action";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { useEffect, useState } from "react";
import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { Field, Picker, Toolbar, FormActions, FormGrid, ListRow, PaginationBar } from "@/components/ui";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { DatePicker } from "@/components/date-picker";
import { Button, SegmentedControl } from "@/components/button";
import { Alert } from "@/components/alert";

import { showToast } from "@/lib/toast";
import { ExcelBar } from "@/components/excel-bar";
import { adminErrorMessage, useAppContext, useIsAdmin, useSiteKode, useSnapshot } from "@/lib/role";
import { saveInput } from "@/lib/api";
import { formatDate, formatHm } from "@/lib/format";
import { hmIssues, lastHmBefore } from "@/lib/import-plan";
import type { EventRec } from "@/lib/engine";
import { EditEvent } from "@/components/edit-event";


export const Route = createFileRoute("/_app/input")({
  validateSearch: (search: Record<string, unknown>): { edit?: number } => {
    const edit = typeof search.edit === "number" ? search.edit : typeof search.edit === "string" ? Number(search.edit) : NaN;
    return Number.isInteger(edit) && edit > 0 ? { edit } : {};
  },
  component: InputPage,
});

type Line = { komponen: string; problem: string };
type LineErrors = { komponen?: string; problem?: string };
type FieldErrors = { cn?: string; hm?: string; mechanic?: string; lines?: LineErrors[] };

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="mt-1.5 flex items-start gap-1 text-xs font-medium leading-4 text-danger">
      <CircleAlert className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}

function focusField(wrapperId: string) {
  const wrapper = document.getElementById(wrapperId);
  const control = wrapper?.querySelector<HTMLElement>("button, input, select, textarea, [tabindex]");
  (control ?? wrapper)?.focus();
  wrapper?.scrollIntoView({ block: "center", behavior: "smooth" });
}
/** A failed save: network/session problems vs the server refusing the data. */
type Failure = { title: string; text: string };

function failureOf(err: unknown): Failure {
  const text = adminErrorMessage(err);
  return text.startsWith("Gagal tersimpan") ? { title: "Gagal tersimpan, coba lagi", text: "Periksa sinyal lalu tekan Simpan lagi. Isian tidak hilang." } : { title: "Tidak bisa disimpan", text };
}

function InputPage() {
  // Catat needs write access to the active site; the server re-checks (403).
  const app = useAppContext();
  const site = useSiteKode();
  const admin = useIsAdmin();
  const key = "mektek:input:v1:"+JSON.stringify([app.user.email,site]);
  return admin ? <InputForm key={key} draftKey={key} /> : <GuestInput />;
}

function GuestInput() {
  return (
    <div className="max-w-xl">
      <PageHeader icon={PageIcon} eyebrow="Pencatatan" title="Catat"
        description="Peranmu di site aktif hanya bisa melihat data." />
      <div className="rounded-2xl border border-line bg-card p-4 text-sm leading-relaxed text-muted">
        Catat dan impor Excel hanya untuk admin site aktif. Kalau kamu admin di site lain, ganti site aktif dulu lewat pemilih site di atas, lalu buka Catat lagi.
      </div>
    </div>
  );
}

function InputForm({draftKey}:{draftKey:string}) {
  const data = useSnapshot();
  const site = useSiteKode();
  const search = Route.useSearch();
  const router = useRouter();
  const navigate = useNavigate({ from: "/input" });
  const [jenis, setJenis] = useState<"GANTI KOMPONEN" | "UPDATE HM">("GANTI KOMPONEN");
  const [cn, setCn] = useState("");
  const [tanggal, setTanggal] = useState(data.today);
  // HM is never prefilled from the last record: a stale reading must not be
  // saved as today's. The last HM is shown as a hint below the field instead.
  // A restored draft may fill HM because that is the user's own typing.
  const [hm, setHm] = useState("");
  const [mechanicName, setMechanicName] = useState("");
  const [lines, setLines] = useState<Line[]>([{ komponen: "", problem: "" }]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<Failure | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<EventRec | null>(null);
  const [find, setFind] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [draftReady,setDraftReady]=useState(false);
  const [restored,setRestored]=useState(false);
  useEffect(()=>{
    try{
      const raw=sessionStorage.getItem(draftKey);
      if(raw){
        const d=JSON.parse(raw);
        if(Date.now()-d.savedAt<86400000 && (d.jenis==="GANTI KOMPONEN"||d.jenis==="UPDATE HM") && typeof d.cn==="string" && typeof d.tanggal==="string" && typeof d.hm==="string" && typeof d.mechanicName==="string" && Array.isArray(d.lines) && d.lines.length>0 && d.lines.every((l:Line)=>typeof l.komponen==="string"&&typeof l.problem==="string")){
          setJenis(d.jenis);setCn(d.cn);setTanggal(d.tanggal);setHm(d.hm);setMechanicName(d.mechanicName);setLines(d.lines);setRestored(true);
        }else sessionStorage.removeItem(draftKey);
      }
    }catch{/* Unavailable or invalid session storage must not block the input form. */}
    setDraftReady(true);
  },[draftKey]);
  useEffect(()=>{
    if(!draftReady)return;
    try{
      if(cn||mechanicName||lines.some(l=>l.komponen||l.problem)||hm)sessionStorage.setItem(draftKey,JSON.stringify({jenis,cn,tanggal,hm,mechanicName,lines,savedAt:Date.now()}));
      else sessionStorage.removeItem(draftKey);
    }catch{/* Draft persistence is optional; keep the current form state. */}
  },[draftReady,draftKey,jenis,cn,tanggal,hm,mechanicName,lines]);
  function discardDraft(){
    try{sessionStorage.removeItem(draftKey);}catch{/* Clear the visible form even if session storage is unavailable. */}
    setRestored(false);setCn("");setTanggal(data.today);setHm("");setErrors({});setMechanicName("");setLines([{komponen:"",problem:""}]);
  }

  useEffect(() => {
    if (search.edit == null) return;
    setEditing(data.events.find((event) => event.id === search.edit) ?? null);
  }, [search.edit, data.events]);

  const lastHm = cn ? lastHmBefore(data.events, cn, tanggal) : null;
  const hmProblem =
    cn && hm !== ""
      ? hmIssues(
          data.events.filter((event) => event.cn === cn),
          tanggal,
          Number(hm),
        )
      : null;

  const hmDrop = cn && hm !== "" && lastHm && Number(hm) < lastHm.hm ? lastHm : null;
  const units = data.units.filter((unit) => unit.status === "Aktif");
  const components = data.components.filter((item) => item.status === "Aktif");
  const needle = find.trim().toLowerCase();
  const filteredEvents = [...data.events]
    .reverse()
    .filter((event) => !needle || `${event.cn} ${event.komponen ?? ""} ${event.problem ?? ""} ${event.mechanicNameDisplay ?? event.mechanicName ?? ""}`.toLowerCase().includes(needle));
  const pageCount = Math.max(1, Math.ceil(filteredEvents.length / perPage));
  const currentPage = Math.min(page, pageCount);
  const start = filteredEvents.length ? (currentPage - 1) * perPage + 1 : 0;
  const end = Math.min(currentPage * perPage, filteredEvents.length);
  const recent = filteredEvents.slice(start ? start - 1 : 0, end);
  const selectedUnit = units.find((unit) => unit.cn === cn) ?? null;
  const unitParts = cn ? data.parts.filter((part) => part.cn === cn && part.aktif) : [];
  const todayCount = data.events.filter((event) => event.tanggal === data.today).length;
  const monthCount = data.events.filter((event) => event.tanggal.startsWith(data.today.slice(0, 7))).length;
  const hmEmptyCount = data.events.filter((event) => event.hm == null).length;
  const recentHm = [...data.events].reverse().filter((event) => event.jenis === "UPDATE HM").slice(0, 3);
  const touched = restored || Boolean(cn || hm || mechanicName || lines.some((line) => line.komponen || line.problem));

  function validate(): { errors: FieldErrors; firstField: string | null } {
    const next: FieldErrors = {};
    let firstField: string | null = null;
    const mark = (fieldId: string) => { if (!firstField) firstField = fieldId; };
    if (!cn) { next.cn = "Pilih CN unit dulu."; mark("input-cn"); }
    else if (!units.some((unit) => unit.cn === cn)) { next.cn = "Unit ini tidak ada di daftar unit aktif. Pilih unit lain."; mark("input-cn"); }
    if (jenis === "UPDATE HM" && hm === "") { next.hm = "Isi angka HM dari meter sekarang."; mark("input-hm"); }
    if (jenis === "GANTI KOMPONEN") {
      if (!mechanicName.trim()) { next.mechanic = "Pilih minimal satu nama mekanik."; mark("input-mechanic"); }
      const seen = new Map<string, number>();
      next.lines = lines.map((line, index) => {
        const lineErrors: LineErrors = {};
        if (!line.komponen) { lineErrors.komponen = "Pilih part."; mark(`input-line-${index}-komponen`); }
        else if (!components.some((item) => item.nama === line.komponen)) { lineErrors.komponen = "Part ini tidak ada di daftar part aktif. Pilih part lain."; mark(`input-line-${index}-komponen`); }
        else if (seen.has(line.komponen)) { lineErrors.komponen = `Part ini sudah dipilih di baris ${(seen.get(line.komponen) ?? 0) + 1}. Pilih part lain.`; mark(`input-line-${index}-komponen`); }
        else seen.set(line.komponen, index);
        if (!line.problem) { lineErrors.problem = "Pilih kerusakan."; mark(`input-line-${index}-problem`); }
        else if (!data.problems.some((item) => item.nama === line.problem)) { lineErrors.problem = "Kerusakan ini tidak ada di daftar. Pilih kerusakan lain."; mark(`input-line-${index}-problem`); }
        return lineErrors;
      });
      if (next.lines.every((line) => !line.komponen && !line.problem)) delete next.lines;
    }
    return { errors: next, firstField };
  }

  async function submit() {
    if (busy) return;
    const check = validate();
    setErrors(check.errors);
    if (check.firstField) {
      focusField(check.firstField);
      return;
    }
    setBusy(true);
    setFailure(null);
    let thrown: Failure | null = null;
    const result = await saveInput({
      data: {
        site,
        jenis,
        cn,
        tanggal,
        hm: hm === "" ? null : Number(hm),
        lines: jenis === "GANTI KOMPONEN" ? lines : [],
        mechanicName: jenis === "GANTI KOMPONEN" ? mechanicName : "",
      },
    }).catch((err: unknown) => {
      thrown = failureOf(err);
      return { ok: false as const, message: thrown.text };
    });
    setBusy(false);
    if (!result.ok) {
      setFailure(thrown ?? { title: "Belum bisa disimpan", text: result.message });
      return;
    }
    discardDraft();
    setLines([{ komponen: "", problem: "" }]);
    if (jenis === "GANTI KOMPONEN") setMechanicName("");
    showToast("Tersimpan. Daftar pantau sudah ikut berubah.");
    await router.invalidate();
  }

  return (
    <div className={`grid min-w-0 items-start gap-3 lg:h-[calc(100dvh-9rem)] lg:items-stretch lg:grid-cols-[minmax(0,32rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,36rem)_minmax(0,1fr)] xl:gap-4 ${touched ? "pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-0" : ""}`}>
      <section className="flex min-w-0 flex-col rounded-2xl border border-line bg-card p-3 lg:min-h-0 lg:overflow-hidden">
        <div className="shrink-0 border-b border-line pb-2.5">
          <PageHeader icon={PageIcon} eyebrow="Pencatatan" title="Catat" />
          <a href="#daftar-catatan" className="mt-2 inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-steel/45 bg-card px-3 text-[13px] font-semibold text-steel hover:bg-soft md:min-h-10 lg:hidden">
            Lihat daftar catatan ({data.events.length.toLocaleString("id-ID")} catatan)
          </a>
        </div>
        <div className={`min-w-0 flex-1 space-y-2.5 pt-2.5 [scroll-padding-bottom:7rem] lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:pb-3 lg:pr-2 ${touched ? "pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-3" : "pb-3"}`}>
        {restored ? <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-soft px-3 py-2 text-xs"><span className="min-w-0 flex-1 basis-40">Draft dipulihkan. Periksa dulu.</span><button type="button" className="inline-flex min-h-11 shrink-0 items-center rounded-lg px-2 font-semibold text-steel hover:bg-card md:min-h-10" onClick={discardDraft}>Hapus draft</button></div> : null}
        {failure ? (
          <Alert tone="danger" title={failure.title} className="mt-3">
            {failure.text}
          </Alert>
        ) : null}
        <SegmentedControl
          label="Jenis catatan"
          value={jenis}
          options={[
            { value: "GANTI KOMPONEN", label: "Ganti part" },
            { value: "UPDATE HM", label: "Catat HM" },
          ]}
          onChange={(value) => { setJenis(value); setErrors({}); }}
        />
        <div className="grid min-w-0 items-start gap-2.5 md:grid-cols-2 md:[&>*:only-child]:col-span-2 lg:grid-cols-1 lg:[&>*:only-child]:col-span-1">
        <section aria-label="Unit dan HM" className="min-w-0"><h3 className="mb-2.5 text-[15px] font-semibold leading-snug text-ink">Unit dan HM</h3>
          <div className="space-y-2.5">
          <div id="input-cn" className="min-w-0">
            <Picker
              label="CN unit *"
              value={cn}
              placeholder="Pilih unit"
              options={units.map((unit) => ({
                value: unit.cn,
                label: unit.cn,
                hint: unit.section || unit.kategori,
              }))}
              onChange={(value) => {
                setCn(value);
                // A typed HM reading belongs to the previously chosen unit.
                setHm("");
                setErrors((old) => ({ ...old, cn: undefined, hm: undefined }));
              }}
            />
            <FieldError id="input-cn-error" message={errors.cn} />
          </div>
          <FormGrid className="grid-cols-2 gap-2.5">
            <div className="min-w-0"><DatePicker label="Tanggal" value={tanggal} max={data.today} onChange={setTanggal} /><p className="mt-1.5 flex min-h-4 items-start gap-1 text-xs leading-5 text-muted">Tanggal catatan dibuat.</p></div>
            <div id="input-hm" className="min-w-0">
              <Field label={jenis === "UPDATE HM" ? "HM unit *" : "HM unit (opsional)"}>
                <Input
                  className={hmProblem || errors.hm ? "border-danger" : undefined}
                  inputMode="numeric"
                  placeholder="Angka di meter"
                  aria-invalid={hmProblem || errors.hm ? true : undefined}
                  aria-describedby={errors.hm ? "hm-note input-hm-error" : "hm-note"}
                  value={hm === "" ? "" : Number(hm).toLocaleString("id-ID")}
                  onChange={(event) => {
                    setHm(event.target.value.replace(/[^\d]/g, ""));
                    setErrors((old) => ({ ...old, hm: undefined }));
                  }}
                />
              </Field>
              <FieldError id="input-hm-error" message={errors.hm} />
              <p
                id="hm-note"
                role={hmProblem || hmDrop ? "alert" : undefined}
                className={`mt-1.5 flex min-h-4 items-start gap-1 text-xs leading-5 ${hmProblem || hmDrop ? "font-medium text-danger" : "text-muted"}`}
              >
                {hmProblem || hmDrop
                  ? <CircleAlert className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  : <Info className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                <span>
                  {hmProblem
                    ? hmProblem
                    : hmDrop
                      ? `HM di bawah ${formatHm(hmDrop.hm)} (${formatDate(hmDrop.tanggal)}). Periksa.`
                      : !cn
                        ? jenis === "UPDATE HM"
                          ? "Pilih unit, lalu isi HM meter."
                          : "Pilih unit. HM boleh kosong."
                        : lastHm
                          ? `HM terakhir ${formatHm(lastHm.hm)} (${formatDate(lastHm.tanggal)}). Isi HM meter.${jenis === "GANTI KOMPONEN" ? " Boleh kosong." : ""}`
                          : `Belum ada HM unit ini. Isi HM meter.${jenis === "GANTI KOMPONEN" ? " Boleh kosong." : ""}`}
                </span>
              </p>
            </div>
          </FormGrid>
          </div>
        </section>
          {jenis === "GANTI KOMPONEN" && (
            <section aria-label="Mekanik dan part" className="min-w-0 border-t border-line pt-2.5 lg:border-t-0 lg:pt-0"><h3 className="text-[15px] font-semibold leading-snug text-ink">Mekanik dan part</h3><p className="mb-2.5 mt-0.5 text-xs leading-relaxed text-muted">Satu mekanik untuk semua part.</p>
            <div className="space-y-2.5">
              <div id="input-mechanic" className="min-w-0" role="group" aria-label="Nama mekanik *">
                <span className="mb-1 block text-[13px] font-medium leading-snug text-ink">Nama mekanik *</span>
                <MechanicPicker value={mechanicName} onChange={(value) => { setMechanicName(value); setErrors((old) => ({ ...old, mechanic: undefined })); }} />
                <FieldError id="input-mechanic-error" message={errors.mechanic} />
              </div>
              {lines.map((line, index) => (
                <div key={index} className="min-w-0 border-t border-line pt-2.5 first:border-t-0 first:pt-0"><FormGrid className="grid-cols-2 gap-2.5">
                  <div id={`input-line-${index}-komponen`} className="min-w-0">
                    <Picker
                      label={`Part ${index + 1} *`}
                      value={line.komponen}
                      placeholder="Pilih part"
                      options={components.map((item) => ({ value: item.nama, label: item.nama, hint: `target ${formatHm(item.spoHm)} HM` }))}
                      onChange={(value) => {
                        setLines(lines.map((item, i) => (i === index ? { ...item, komponen: value } : item)));
                        setErrors((old) => ({ ...old, lines: old.lines?.map((item, i) => (i === index ? { ...item, komponen: undefined } : item)) }));
                      }}
                    />
                    <FieldError id={`input-line-${index}-komponen-error`} message={errors.lines?.[index]?.komponen} />
                  </div>
                  <div id={`input-line-${index}-problem`} className="min-w-0">
                    <Picker
                      label="Kerusakan *"
                      value={line.problem}
                      placeholder="Pilih kerusakan"
                      options={data.problems.map((item) => ({ value: item.nama, label: item.nama }))}
                      onChange={(value) => {
                        setLines(lines.map((item, i) => (i === index ? { ...item, problem: value } : item)));
                        setErrors((old) => ({ ...old, lines: old.lines?.map((item, i) => (i === index ? { ...item, problem: undefined } : item)) }));
                      }}
                    />
                    <FieldError id={`input-line-${index}-problem-error`} message={errors.lines?.[index]?.problem} />
                  </div>
                  </FormGrid>
                  {lines.length > 1 && (
                    <Button variant="dangerSoft" size="sm" className="mt-2.5 w-full justify-center whitespace-nowrap min-[480px]:w-auto min-[480px]:min-w-44" aria-label={`Hapus baris part ${index + 1}`} title={`Hapus baris part ${index + 1}`} onClick={() => { setLines(lines.filter((_, i) => i !== index)); setErrors((old) => ({ ...old, lines: undefined })); }}>
                      <Trash2 className="size-4 shrink-0" aria-hidden="true" /> Hapus baris part
                    </Button>
                  )}
                </div>
              ))}
              <Button variant="secondary" className="w-full justify-center whitespace-nowrap min-[480px]:w-auto min-[480px]:min-w-44" aria-label="Tambah part, tanggal sama" title="Tambah part, tanggal sama" onClick={() => setLines([...lines, { komponen: "", problem: "" }])}>
                <Plus className="size-4 shrink-0" aria-hidden="true" /> Tambah part
              </Button>
            </div>
            </section>
          )}
        </div>
          {selectedUnit ? (
            <dl className="grid min-w-0 grid-cols-2 gap-x-3 gap-y-2 border-t border-line pt-2.5 text-xs sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4" aria-label="Konteks unit terpilih">
              <div className="min-w-0"><dt className="font-medium text-muted">Model unit</dt><dd className="mt-0.5 break-words font-semibold text-ink">{selectedUnit.model || "-"}</dd></div>
              <div className="min-w-0"><dt className="font-medium text-muted">Section</dt><dd className="mt-0.5 break-words font-semibold text-ink">{selectedUnit.section || selectedUnit.kategori || "-"}</dd></div>
              <div className="min-w-0"><dt className="font-medium text-muted">HM terakhir</dt><dd className="mt-0.5 break-words font-semibold tabular-nums text-ink">{lastHm ? `${formatHm(lastHm.hm)} HM · ${formatDate(lastHm.tanggal)}` : "Belum ada"}</dd></div>
              <div className="min-w-0"><dt className="font-medium text-muted">Part terpasang</dt><dd className="mt-0.5 break-words font-semibold tabular-nums text-ink">{unitParts.length.toLocaleString("id-ID")} part aktif</dd></div>
            </dl>
          ) : null}
          <dl className="grid min-w-0 grid-cols-2 gap-x-3 gap-y-2 border-t border-line pt-2.5 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4" aria-label="Ringkasan catatan">
            <div className="min-w-0"><dt className="text-xs font-medium text-muted">Catatan hari ini</dt><dd className="mt-0.5 text-base font-bold tabular-nums text-ink">{todayCount.toLocaleString("id-ID")} <small className="text-[11px] font-medium text-muted">catatan</small></dd></div>
            <div className="min-w-0"><dt className="text-xs font-medium text-muted">Catatan bulan ini</dt><dd className="mt-0.5 text-base font-bold tabular-nums text-ink">{monthCount.toLocaleString("id-ID")} <small className="text-[11px] font-medium text-muted">catatan</small></dd></div>
            <div className="min-w-0"><dt className="text-xs font-medium text-muted">HM belum diisi</dt><dd className={`mt-0.5 text-base font-bold tabular-nums ${hmEmptyCount ? "text-danger" : "text-ink"}`}>{hmEmptyCount.toLocaleString("id-ID")} <small className="text-[11px] font-medium text-muted">catatan</small></dd></div>
            <div className="min-w-0"><dt className="text-xs font-medium text-muted">Unit aktif</dt><dd className="mt-0.5 text-base font-bold tabular-nums text-ink">{units.length.toLocaleString("id-ID")} <small className="text-[11px] font-medium text-muted">unit</small></dd></div>
          </dl>
          {jenis === "UPDATE HM" ? (
            <section aria-label="Catatan HM terakhir" className="min-w-0 border-t border-line pt-2.5">
              <h3 className="text-[15px] font-semibold leading-snug text-ink">Catatan HM terakhir</h3>
              {recentHm.length ? (
                <ul className="mt-1 min-w-0 divide-y divide-line/70">
                  {recentHm.map((event) => (
                    <li key={event.id} className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2 text-[13px]">
                      <span className="min-w-0 break-words"><span className="break-all font-mono font-semibold text-steel">{event.cn}</span> · <span className="tabular-nums text-muted">{formatDate(event.tanggal)}</span></span>
                      <span className="shrink-0 font-bold tabular-nums text-ink">{event.hm == null ? "HM kosong" : `${formatHm(event.hm)} HM`}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-1 text-[13px] text-muted">Belum ada catatan HM. Catatan HM pertama akan tampil di sini.</p>}
              {selectedUnit && unitParts.length ? (
                <p className="mt-2 break-words border-t border-line pt-2 text-[13px] leading-relaxed text-muted">
                  Part terpasang di <span className="break-all font-mono font-semibold text-steel">{selectedUnit.cn}</span>: {unitParts.slice(0, 6).map((part) => part.komponen).join(", ")}{unitParts.length > 6 ? `, dan ${(unitParts.length - 6).toLocaleString("id-ID")} part lain` : ""}.
                </p>
              ) : null}
            </section>
          ) : null}
          <details className="group border-t border-line">
            <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-2 text-xs font-semibold text-steel [&::-webkit-details-marker]:hidden"><span className="inline-flex min-w-0 items-center gap-1.5"><FileSpreadsheet className="size-4 shrink-0" aria-hidden="true" /><span className="break-words">Impor / unduh Excel</span></span><ChevronDown className="size-4 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden="true" /></summary>
            <div className="pb-1 pt-1"><ExcelBar parts={data.parts} events={data.events} today={data.today} secondary /></div>
          </details>
        </div>
        <FormActions className={touched ? "shrink-0 shadow-[0_-10px_18px_-14px_rgb(0_0_0/0.4)] lg:mt-0 lg:border-t lg:border-line lg:pt-2.5 lg:shadow-none" : "static shrink-0 shadow-none lg:mt-0 lg:border-t lg:border-line lg:pt-2.5"}>
          <Button variant="secondary" disabled={busy} onClick={discardDraft}>
            Hapus draft
          </Button>
          <Button variant="primary" className="whitespace-nowrap" loading={busy} disabled={Boolean(hmProblem)} aria-label="Simpan catatan" title="Simpan catatan" onClick={() => void submit()}>
            Simpan catatan
          </Button>
        </FormActions>
      </section>
      <section id="daftar-catatan" className="flex min-w-0 scroll-mt-28 flex-col overflow-hidden rounded-2xl border border-line bg-card lg:min-h-0 lg:scroll-mt-16">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2.5">
          <div className="min-w-0">
            <h2 className="break-words text-[15px] font-semibold">Daftar catatan</h2>
            <p className="mt-0.5 text-[13px] tabular-nums text-muted">{needle ? `${filteredEvents.length.toLocaleString("id-ID")} hasil pencarian` : `${data.events.length.toLocaleString("id-ID")} catatan, terbaru di atas`}</p>
          </div>
        </div>
        <div className="shrink-0 border-b border-line px-3 py-2.5">
          <Toolbar search={
            <label className="relative block min-w-0">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 shrink-0 -translate-y-1/2 text-muted" aria-hidden="true" />
              <Input className="pl-9" type="search" aria-label="Cari catatan" placeholder="Cari unit / part / mekanik" value={find} onChange={(event) => { setFind(event.target.value); setPage(1); }} />
            </label>
          } />
        </div>
        <ul className="grid min-h-0 content-start items-stretch gap-2 bg-soft/30 p-2.5 pb-4 [scroll-padding-bottom:1rem] sm:grid-cols-2 sm:p-3 sm:[&>li:only-child]:col-span-2 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:shadow-[inset_0_-18px_14px_-14px_rgb(0_0_0/0.28)]">
          {recent.map((event) => (
            <li key={event.id} className="min-w-0 cursor-pointer" onClick={() => setEditing(event)}>
              <ListRow
                title={<span className="font-mono">{event.cn}</span>}
                meta={<span title={`${formatDate(event.tanggal)}${event.jenis === "GANTI KOMPONEN" ? ` · ${event.komponen ?? ""} · Mekanik: ${(event.mechanicNameDisplay ?? event.mechanicName) || "Belum dicatat"}` : ""}`}>
                  <span className="whitespace-nowrap tabular-nums">{formatDate(event.tanggal)}</span>
                  {event.jenis === "GANTI KOMPONEN" ? <> · {event.komponen} · {(event.mechanicNameDisplay ?? event.mechanicName) || "Mekanik kosong"}</> : null}
                </span>}
                value={event.hm == null ? undefined : formatHm(event.hm)}
                valueLabel={event.hm == null ? undefined : "HM"}
                badge={<span className="flex w-fit max-w-full flex-wrap justify-end gap-1">
                  <Badge className="shrink-0" tone={event.jenis === "UPDATE HM" ? "steel" : "info"} title={event.jenis === "UPDATE HM" ? "Catatan angka HM saja, tanpa ganti part" : "Catatan ganti part"}>{event.jenis === "UPDATE HM" ? "Catat HM" : "Ganti part"}</Badge>
                  {event.hm == null ? <Badge className="shrink-0" tone="warning" title="HM belum diisi">HM kosong</Badge> : null}
                </span>}
                actions={
                  <RowAction
                    kind="edit"
                    aria-label={`Ubah catatan ${event.cn} ${formatDate(event.tanggal)}`}
                    onClick={(click) => {
                      click.stopPropagation();
                      setEditing(event);
                    }}
                  />
                }
              />
            </li>
          ))}
          {!recent.length ? (
            <li className="sm:col-span-2"><EmptyState compact message="Tidak ada catatan yang sesuai pencarian." /></li>
          ) : null}
        </ul>
        <PaginationBar className="shrink-0 border-t border-line bg-card shadow-[0_-8px_16px_-12px_rgb(0_0_0/0.35)]" total={filteredEvents.length} start={start} end={end} noun="catatan"
          page={currentPage} pageCount={pageCount} perPage={perPage} sizes={[10, 20, 50]}
          onPage={setPage} onPerPage={(size) => { setPerPage(size); setPage(1); }} />
      </section>
      {editing && (
        <EditEvent
          event={editing}
          components={components.map((item) => item.nama)}
          problems={data.problems.map((item) => item.nama)}
          today={data.today}
          onClose={() => {
            setEditing(null);
            void navigate({ search: {}, replace: true });
          }}
          onSaved={async () => {
            setEditing(null);
            await router.invalidate();
          }}
        />
      )}
    </div>
  );
}
