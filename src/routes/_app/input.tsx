import { MechanicPicker } from "@/components/mechanic-picker";
import { ClipboardPenLine as PageIcon, Info, CircleAlert, Plus, Search, ChevronDown, ChevronRight, FileSpreadsheet, Trash2 } from "lucide-react";
import { RowAction } from "@/components/row-action";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { PageControls } from "@/components/ui/page-controls";
import { useEffect, useState } from "react";
import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { Field, Picker, Toolbar, FormActions, SectionCard, FormGrid, ListRow, Modal } from "@/components/ui";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { DatePicker } from "@/components/date-picker";
import { SectionMultiPicker, matchesSections, sectionOf, sectionOptions } from "@/components/section-filter";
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
        description="Akun ini hanya bisa melihat site yang sedang aktif." />
      <div className="rounded-2xl border border-line bg-card p-4 text-sm leading-relaxed text-muted">
        Catat dan impor Excel hanya untuk admin site yang dipilih. Kalau kamu admin di site lain, ganti site dulu lewat menu profil, lalu buka Catat lagi.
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
  const [detail, setDetail] = useState<EventRec | null>(null);
  const [find, setFind] = useState("");
  const [selectedSections, setSelectedSections] = useState<string[]>([]);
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
  const selectedUnit = units.find((unit) => unit.cn === cn) ?? null;
  const filledLines = lines.filter((line) => line.komponen || line.problem).length;
  const components = data.components.filter((item) => item.status === "Aktif");
  const needle = find.trim().toLowerCase();
  const unitSection = new Map(data.units.map((unit) => [unit.cn, sectionOf(unit)]));
  const filteredEvents = [...data.events]
    .reverse()
    .filter((event) => matchesSections(unitSection.get(event.cn) ?? "Tanpa lokasi", selectedSections))
    .filter((event) => event.jenis === jenis)
    .filter((event) => !needle || `${event.cn} ${event.komponen ?? ""} ${event.problem ?? ""} ${event.mechanicNameDisplay ?? event.mechanicName ?? ""}`.toLowerCase().includes(needle));
  const pageCount = Math.max(1, Math.ceil(filteredEvents.length / perPage));
  const currentPage = Math.min(page, pageCount);
  const start = filteredEvents.length ? (currentPage - 1) * perPage + 1 : 0;
  const end = Math.min(currentPage * perPage, filteredEvents.length);
  const recent = filteredEvents.slice(start ? start - 1 : 0, end);

  const missing: string[] = [];
  if (!cn) missing.push("pilih unit (CN)");
  if (jenis === "UPDATE HM" && hm === "") missing.push("isi HM");
  if (jenis === "GANTI KOMPONEN") {
    if (!mechanicName.trim()) missing.push("pilih mekanik");
    if (lines.some((line) => !line.komponen)) missing.push("pilih part");
    if (lines.some((line) => !line.problem)) missing.push("pilih jenis pekerjaan / kerusakan");
  }
  const incomplete = missing.length > 0;

  function validate(): { errors: FieldErrors; firstField: string | null } {
    const next: FieldErrors = {};
    let firstField: string | null = null;
    const mark = (fieldId: string) => { if (!firstField) firstField = fieldId; };
    if (!cn) { next.cn = "Pilih Kode unit (CN) dulu."; mark("input-cn"); }
    else if (!units.some((unit) => unit.cn === cn)) { next.cn = "Unit ini tidak ada di daftar unit status aktif. Pilih unit lain."; mark("input-cn"); }
    if (jenis === "UPDATE HM" && hm === "") { next.hm = "Isi angka HM dari meter sekarang."; mark("input-hm"); }
    if (jenis === "GANTI KOMPONEN") {
      if (!mechanicName.trim()) { next.mechanic = "Pilih minimal satu nama mekanik."; mark("input-mechanic"); }
      const seen = new Map<string, number>();
      next.lines = lines.map((line, index) => {
        const lineErrors: LineErrors = {};
        if (!line.komponen) { lineErrors.komponen = "Pilih part."; mark(`input-line-${index}-komponen`); }
        else if (!components.some((item) => item.nama === line.komponen)) { lineErrors.komponen = "Part ini tidak ada di daftar part status aktif. Pilih part lain."; mark(`input-line-${index}-komponen`); }
        else if (seen.has(line.komponen)) { lineErrors.komponen = `Part ini sudah dipilih di baris ${(seen.get(line.komponen) ?? 0) + 1}. Pilih part lain.`; mark(`input-line-${index}-komponen`); }
        else seen.set(line.komponen, index);
        if (!line.problem) { lineErrors.problem = "Pilih jenis pekerjaan / kerusakan."; mark(`input-line-${index}-problem`); }
        else if (!data.problems.some((item) => item.nama === line.problem)) { lineErrors.problem = "Jenis pekerjaan / kerusakan ini tidak ada di daftar. Pilih yang lain."; mark(`input-line-${index}-problem`); }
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
    <div className="grid min-w-0 items-start gap-2 lg:grid-cols-[minmax(0,34rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,42rem)_minmax(0,1fr)] xl:gap-4">
      <section className="flex min-w-0 flex-col rounded-2xl border border-line bg-card p-3 lg:max-h-[calc(100dvh-9.5rem)] lg:min-h-0 lg:overflow-hidden">
        <div className="shrink-0 border-b border-line pb-2.5">
          <PageHeader icon={PageIcon} eyebrow="Pencatatan" title="Catat"
            description="Ganti part atau catat HM. Periksa HM sebelum simpan." />
        </div>
        <div className="min-w-0 space-y-2 pt-2 [scroll-padding-bottom:3rem] lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:pb-1 lg:pr-2">
        <p className="rounded-xl border border-line bg-soft/50 px-3 py-2 text-xs leading-relaxed text-muted"><strong className="text-ink">HM = jam kerja mesin (hour meter), CN = nomor unit.</strong> Contoh: CN DT001, HM 12.019 berarti mesin unit itu sudah bekerja 12.019 jam.</p>
        {restored ? <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-soft px-3 py-2 text-xs"><span className="min-w-0 flex-1 basis-40">Isian tersimpan dipulihkan. Periksa dulu.</span><button type="button" className="inline-flex min-h-9 shrink-0 items-center rounded-lg px-2 font-semibold text-steel hover:bg-card" onClick={discardDraft}>Hapus isian tersimpan</button></div> : null}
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
          onChange={(value) => { setJenis(value); setErrors({}); setPage(1); }}
        />
        <div className="grid min-w-0 items-stretch gap-2 md:grid-cols-2 md:[&>*:only-child]:col-span-2 lg:grid-cols-1 lg:[&>*:only-child]:col-span-1">
        <SectionCard title="Unit dan HM" description="Unit, tanggal, dan HM meter." className="flex h-full min-w-0 flex-col [&>div]:flex [&>div]:min-h-0 [&>div]:flex-1 [&>div]:flex-col">
          <div className="flex min-h-0 flex-1 flex-col space-y-2.5">
          <div id="input-cn" className="min-w-0">
            <Picker
              label="Kode unit (CN) *"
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
          <FormGrid className="grid-cols-2 gap-2">
            <DatePicker label="Tanggal" value={tanggal} max={data.today} onChange={setTanggal} />
            <div id="input-hm" className="min-w-0">
              <Field label={jenis === "UPDATE HM" ? "HM unit *" : "HM unit (opsional)"}>
                <Input
                  className={hmProblem || errors.hm ? "border-danger" : undefined}
                  inputMode="numeric"
                  placeholder="Angka HM"
                  aria-invalid={hmProblem || errors.hm ? true : undefined}
                  aria-describedby={errors.hm ? "hm-note input-hm-error" : "hm-note"}
                  value={hm}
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
          <div className="flex flex-1 flex-col justify-center rounded-xl bg-soft/40 px-2.5 py-2 text-xs leading-relaxed text-muted" aria-label="Kelengkapan isian unit dan HM">
            <p className="font-semibold text-ink">Kelengkapan</p>
            <ul className="mt-1 space-y-0.5">
              <li>{cn ? "✓" : "○"} Unit {cn || "belum dipilih"}</li>
              <li>{tanggal ? "✓" : "○"} Tanggal {tanggal ? formatDate(tanggal) : "belum diisi"}</li>
              <li>{hm ? "✓" : "○"} HM meter {hm || (jenis === "UPDATE HM" ? "wajib diisi" : "boleh kosong")}</li>
            </ul>
          </div>
          <dl className="mt-auto grid grid-cols-3 gap-1.5 pt-1 text-xs" aria-label="Ringkasan site dan unit terpilih">
            <div className="min-w-0 rounded-lg bg-soft/60 px-2 py-1.5"><dt className="truncate text-[11px] text-muted">Site</dt><dd className="truncate font-semibold" title={data.site.nama}>{data.site.nama}</dd></div>
            <div className="min-w-0 rounded-lg bg-soft/60 px-2 py-1.5"><dt className="truncate text-[11px] text-muted">Unit</dt><dd className="truncate font-semibold" title={selectedUnit ? `${selectedUnit.cn} · ${selectedUnit.section || selectedUnit.kategori || selectedUnit.model || ""}` : "Belum dipilih"}>{selectedUnit ? selectedUnit.cn : "Belum dipilih"}</dd></div>
            <div className="min-w-0 rounded-lg bg-soft/60 px-2 py-1.5"><dt className="truncate text-[11px] text-muted">Section / kategori</dt><dd className="truncate font-semibold" title={selectedUnit ? (selectedUnit.section || selectedUnit.kategori || selectedUnit.model || "Belum diisi") : "Belum dipilih"}>{selectedUnit ? (selectedUnit.section || selectedUnit.kategori || selectedUnit.model || "Belum diisi") : "Belum dipilih"}</dd></div>
          </dl>
          </div>
        </SectionCard>
          {jenis === "GANTI KOMPONEN" && (
            <SectionCard title="Mekanik dan part" description="Satu mekanik untuk semua part." className="flex h-full min-w-0 flex-col [&>div]:flex [&>div]:min-h-0 [&>div]:flex-1 [&>div]:flex-col">
            <div className="flex min-h-0 flex-1 flex-col space-y-2.5">
              <div id="input-mechanic" className="min-w-0" role="group" aria-label="Nama mekanik *">
                <span className="mb-1 block text-[13px] font-medium leading-snug text-ink">Nama mekanik *</span>
                <MechanicPicker value={mechanicName} onChange={(value) => { setMechanicName(value); setErrors((old) => ({ ...old, mechanic: undefined })); }} />
                <FieldError id="input-mechanic-error" message={errors.mechanic} />
              </div>
              {lines.map((line, index) => (
                <div key={index} className="min-w-0 rounded-xl border border-line bg-soft/40 p-2.5"><FormGrid className="grid-cols-2 gap-2">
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
                      label="Jenis pekerjaan / kerusakan *"
                      value={line.problem}
                      placeholder="Pilih jenis pekerjaan / kerusakan"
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
                    <div className="mt-2 grid grid-cols-2 items-stretch gap-2">
                      <span className="flex min-w-0 items-center truncate rounded-lg bg-card px-2.5 text-xs text-muted" title={line.komponen || `Baris part ${index + 1}`}>Baris {index + 1}{line.komponen ? ` · ${line.komponen}` : ""}</span>
                      <Button variant="dangerSoft" size="sm" className="w-full justify-center px-2" aria-label={`Hapus baris part ${index + 1}`} title={`Hapus baris part ${index + 1}`} onClick={() => { setLines(lines.filter((_, i) => i !== index)); setErrors((old) => ({ ...old, lines: undefined })); }}>
                        <Trash2 className="size-4 shrink-0" aria-hidden="true" /> Hapus baris
                      </Button>
                    </div>
                  )}
                </div>
              ))}
              <div className="mt-auto grid grid-cols-1 items-stretch gap-2 pt-1">
                <span className="flex min-h-9 min-w-0 items-center justify-center truncate rounded-lg bg-soft/60 px-2.5 text-xs text-muted" title={`${lines.length} baris part, tanggal sama`}>{filledLines}/{lines.length} part terisi · tanggal sama</span>
                <Button variant="secondary" className="w-full justify-center px-2" aria-label="Tambah part, tanggal sama" title="Tambah part, tanggal sama" onClick={() => setLines([...lines, { komponen: "", problem: "" }])}>
                  <Plus className="size-4 shrink-0" aria-hidden="true" /> Tambah part
                </Button>
              </div>
            </div>
            </SectionCard>
          )}
        </div>
          <details className="group rounded-xl border border-line bg-soft/30">
            <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-2 px-3 text-xs font-semibold text-steel [&::-webkit-details-marker]:hidden"><span className="inline-flex min-w-0 items-center gap-1.5"><FileSpreadsheet className="size-4 shrink-0" aria-hidden="true" /><span className="truncate">Impor / unduh Excel</span></span><ChevronDown className="size-4 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden="true" /></summary>
            <div className="border-t border-line p-2.5"><ExcelBar parts={data.parts} events={data.events} today={data.today} secondary /></div>
          </details>
        </div>
        {incomplete ? <p role="status" className="mt-2 shrink-0 rounded-xl border border-line bg-soft/50 px-3 py-2 text-xs leading-relaxed text-muted">Lengkapi dulu: {missing.join(", ")}. Tombol Simpan catatan aktif setelah lengkap.</p> : null}
        <FormActions className="mt-2 grid shrink-0 grid-cols-2 items-stretch gap-2 [&_button]:w-full [&_button]:justify-center lg:border-t lg:border-line lg:pt-2">
          <Button variant="secondary" disabled={busy} onClick={discardDraft}>
            Hapus isian tersimpan
          </Button>
          <Button variant="primary" loading={busy} disabled={Boolean(hmProblem)} aria-disabled={incomplete || undefined} className={incomplete ? "opacity-50 saturate-50" : undefined} aria-label={incomplete ? `Simpan catatan, lengkapi dulu: ${missing.join(", ")}` : "Simpan catatan"} title={incomplete ? `Lengkapi dulu: ${missing.join(", ")}` : "Simpan catatan"} onClick={() => void submit()}>
            Simpan catatan
          </Button>
        </FormActions>
      </section>
      <section className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-card lg:max-h-[calc(100dvh-9.5rem)] lg:min-h-0">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2.5">
          <h2 className="min-w-0 truncate text-[15px] font-semibold">{jenis === "UPDATE HM" ? "Daftar catatan HM" : "Daftar ganti part"}</h2>
          <span className="shrink-0 rounded-md bg-soft px-2 py-1 text-[11px] font-semibold tabular-nums text-muted">{needle ? `${filteredEvents.length.toLocaleString("id-ID")} hasil` : `${filteredEvents.length.toLocaleString("id-ID")} catatan`}</span>
        </div>
        <div className="shrink-0 border-b border-line px-3 py-2.5">
          <Toolbar className="[&_[data-slot='field-label']]:sr-only [&_[data-slot='field']]:space-y-0 [&_[data-slot='field']>button]:!mt-0" filters={<SectionMultiPicker value={selectedSections} options={sectionOptions(data.units)} onChange={(value) => { setSelectedSections(value); setPage(1); }} />} search={
            <label className="relative block min-w-0">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 shrink-0 -translate-y-1/2 text-muted" aria-hidden="true" />
              <Input className="pl-9" type="search" aria-label="Cari catatan" placeholder="Cari unit, part, atau mekanik…" value={find} onChange={(event) => { setFind(event.target.value); setPage(1); }} />
            </label>
          } />
        </div>
        <ul className="grid min-h-0 content-start gap-1.5 bg-soft/30 p-2 sm:grid-cols-2 sm:p-2.5 sm:[&>li:only-child]:col-span-2 lg:flex-1 lg:grid-cols-1 lg:[&>li:only-child]:col-span-1 lg:overflow-y-auto lg:overscroll-contain">
          {recent.map((event) => (
            <li key={event.id} className="min-w-0 [&>article]:h-full">
              <ListRow onOpen={() => setDetail(event)} openLabel={`Lihat detail catatan ${event.cn} ${formatDate(event.tanggal)}`} className="h-full"
                title={<span className="font-mono">{event.cn}</span>}
                meta={<span title={`${formatDate(event.tanggal)} · ${event.jenis === "UPDATE HM" ? "Catat HM" : event.komponen ?? ""}${event.jenis === "GANTI KOMPONEN" ? ` · Mekanik: ${(event.mechanicNameDisplay ?? event.mechanicName) || "Belum dicatat"}` : ""}`}>
                  <span className="whitespace-nowrap tabular-nums">{formatDate(event.tanggal)}</span> · {event.jenis === "UPDATE HM" ? "Catat HM" : event.komponen}
                  {event.jenis === "GANTI KOMPONEN" ? <> · {(event.mechanicNameDisplay ?? event.mechanicName) || "Mekanik kosong"}</> : null}
                </span>}
                value={event.hm == null ? undefined : formatHm(event.hm)}
                valueLabel={event.hm == null ? undefined : "HM"}
                badge={<span className="flex w-fit max-w-full flex-wrap items-center justify-end gap-1">
                  <Badge className="shrink-0" tone={event.jenis === "UPDATE HM" ? "steel" : "info"} title={event.jenis === "UPDATE HM" ? "Catatan angka HM" : "Ganti part"}>{event.jenis === "UPDATE HM" ? "HM" : "Ganti part"}</Badge>
                  {event.hm == null ? <Badge className="shrink-0" tone="warning" title="HM belum diisi">HM kosong</Badge> : null}
                  <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true" />
                </span>}
              />
            </li>
          ))}
          {!recent.length ? (
            <li><EmptyState compact message="Tidak ada catatan yang sesuai pencarian." /></li>
          ) : null}
        </ul>
        <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 px-3 py-2.5 [&_[data-slot=page-controls]]:w-full [&_[data-slot=page-controls]]:justify-end shrink-0 border-t border-line bg-card">
          <p className="text-xs tabular-nums text-muted" aria-live="polite">{start.toLocaleString("id-ID")}–{end.toLocaleString("id-ID")} dari {filteredEvents.length.toLocaleString("id-ID")}</p>
          <PageControls page={currentPage} pageCount={pageCount} perPage={perPage} sizes={[10, 20, 50]}
            onPage={setPage} onPerPage={(size) => { setPerPage(size); setPage(1); }} />
        </div>
      </section>
      <Modal open={detail !== null} title={detail ? `Detail catatan · ${detail.cn}` : "Detail catatan"}
        description={detail ? `${formatDate(detail.tanggal)} · ${detail.jenis === "UPDATE HM" ? "Catat HM" : "Ganti part"}` : undefined}
        onClose={() => setDetail(null)}>
        {detail ? (
          <div className="space-y-2">
            <dl className="grid grid-cols-2 gap-1.5 text-sm sm:grid-cols-3">
              {([
                ["Unit", detail.cn],
                ["Tanggal", formatDate(detail.tanggal)],
                ["Jenis", detail.jenis === "UPDATE HM" ? "Catat HM" : "Ganti part"],
                ["Part", detail.jenis === "UPDATE HM" ? "-" : (detail.komponen || "-")],
                ["Jenis pekerjaan / kerusakan", detail.jenis === "UPDATE HM" ? "Tidak ada (catat HM)" : (detail.problem || "Belum dicatat")],
                ["HM unit", detail.hm == null ? "Belum diisi" : `${formatHm(detail.hm)} HM`],
                ["Mekanik", detail.jenis === "UPDATE HM" ? "Tidak ada (catat HM)" : ((detail.mechanicNameDisplay ?? detail.mechanicName) || "Belum dicatat")],
                ["Site", data.site.nama],
              ] as [string, string][]).map(([label, value]) => (
                <div key={label} className="min-w-0 rounded-xl border border-line bg-soft/40 px-3 py-2">
                  <dt className="truncate text-[11px] text-muted">{label}</dt>
                  <dd className="mt-0.5 break-words font-semibold leading-snug" title={value}>{value}</dd>
                </div>
              ))}
            </dl>
            <DialogFooter>
              <RowAction kind="edit" aria-haspopup="dialog" aria-label={`Ubah catatan ${detail.cn} ${formatDate(detail.tanggal)}`}
                onClick={() => { const event = detail; setDetail(null); setEditing(event); }} />
            </DialogFooter>
          </div>
        ) : null}
      </Modal>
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
