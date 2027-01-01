import { popupFactWide } from "@/lib/popup-facts";
import { syncAfterMutation } from "@/lib/mutation-sync";
import { CatatBacklogFollowup, CatatBacklogRequest } from "@/components/catat-backlog";
import { useCardPagination } from "@/lib/use-card-pagination";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { MechanicPicker } from "@/components/mechanic-picker";
import { ClipboardPenLine as PageIcon, Info, CircleAlert, Plus, Search, ChevronDown, ChevronRight, FileSpreadsheet, Trash2 } from "lucide-react";
import { RowAction } from "@/components/row-action";
import { EmptyState } from "@/components/empty-state";
import { BentoGrid } from "@/components/ui/bento-grid";
import { PageHeader } from "@/components/page-header";
import { PageControls } from "@/components/ui/page-controls";
import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { Field, Picker, Toolbar, FormActions, SectionCard, FormGrid, ListRow, Modal } from "@/components/ui";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge, BadgeGroup } from "@/components/ui/badge";
import { activityBadgeTone } from "@/lib/badge-semantics";
import { DatePicker } from "@/components/date-picker";
import { SectionMultiPicker, matchesSections, sectionOf, sectionOptions } from "@/components/section-filter";
import { Button, SegmentedControl } from "@/components/button";
import { Alert } from "@/components/alert";

import { buttonClass } from "@/lib/button-style";
import { HistoricalReconciliation } from "@/components/historical-reconciliation";
import { ExcelBar } from "@/components/excel-bar";
import { adminErrorMessage, useAppContext, useIsAdmin, useSiteKode, useSnapshot } from "@/lib/role";
import { saveInput } from "@/lib/api";
import { formatDate, formatHm } from "@/lib/format";
import { hmIssues, lastHmBefore } from "@/lib/import-plan";
import { parseWholeHm, WHOLE_HM_MESSAGE } from "@/lib/strict-numbers";
import type { EventRec } from "@/lib/engine";
import { EditEvent } from "@/components/edit-event";
import { displayPartName } from "@/components/part-card";


export const Route = createFileRoute("/_app/input")({
  validateSearch: (search: Record<string, unknown>): { edit?: number; jenis?: "UPDATE HM" | "GANTI KOMPONEN" } => {
    const edit = typeof search.edit === "number" ? search.edit : typeof search.edit === "string" ? Number(search.edit) : NaN;
    const jenis = search.jenis==="UPDATE HM"||search.jenis==="GANTI KOMPONEN"?search.jenis:undefined;
    return { ...(Number.isInteger(edit)&&edit>0?{edit}:{}), ...(jenis?{jenis}:{}) };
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
      <PageHeader icon={PageIcon} title="Catat"
        description="Akun lihat saja di site ini." />
      <div className="rounded-2xl border border-line bg-card p-2.5 text-sm leading-relaxed text-muted sm:p-3">
        Catat/impor hanya admin site ini — ganti site di profil bila perlu.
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
  const [jenis, setJenis] = useState<"GANTI KOMPONEN" | "UPDATE HM">(search.jenis??"GANTI KOMPONEN");
  const [cn, setCn] = useState("");
  const [tanggal, setTanggal] = useState(data.today);
  // HM is never prefilled from the last record: a stale reading must not be
  // saved as today's. The last HM is shown as a hint below the field instead.
  // A restored draft may fill HM because that is the user's own typing.
  const [hm, setHm] = useState("");
  const [mechanicIds, setMechanicIds] = useState<number[]>([]);
  const [legacyDraftMechanic, setLegacyDraftMechanic] = useState("");
  const [hmWork,setHmWork]=useState("");
  const [note,setNote]=useState("");
  const [lines, setLines] = useState<Line[]>([{ komponen: "", problem: "" }]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<Failure | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<EventRec | null>(null);
  const [detail, setDetail] = useState<EventRec | null>(null);
  const [find, setFind] = useState("");
  const [selectedSections, setSelectedSections] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const {gridRef,perPage,setPerPage,sizes} = useCardPagination([10,20,50],setPage);
  const [draftReady,setDraftReady]=useState(false);
  const [restored,setRestored]=useState(false);
  const [confirmDiscard,setConfirmDiscard]=useState(false);
  const [confirmMissingHm,setConfirmMissingHm]=useState(false);
  const [savedEventIds,setSavedEventIds]=useState<number[]>([]);
  const [recentReplacement,setRecentReplacement]=useState<{cn:string;parts:string[]}|null>(null);
  useEffect(()=>{
    try{
      const raw=sessionStorage.getItem(draftKey);
      if(raw){
        const d=JSON.parse(raw);
        if(Date.now()-d.savedAt<86400000 && (d.jenis==="GANTI KOMPONEN"||d.jenis==="UPDATE HM") && typeof d.cn==="string" && typeof d.tanggal==="string" && typeof d.hm==="string" && (Array.isArray(d.mechanicIds)||typeof d.mechanicName==="string") && Array.isArray(d.lines) && d.lines.length>0 && d.lines.every((l:Line)=>typeof l.komponen==="string"&&typeof l.problem==="string")){
          setJenis(d.jenis);setCn(d.cn);setTanggal(d.tanggal);setHm(d.hm);setMechanicIds(Array.isArray(d.mechanicIds)?d.mechanicIds.filter((id:unknown)=>typeof id==="number"&&Number.isSafeInteger(id)&&id>0):[]);setLegacyDraftMechanic(typeof d.legacyDraftMechanic==="string"?d.legacyDraftMechanic:!Array.isArray(d.mechanicIds)&&typeof d.mechanicName==="string"?d.mechanicName:"");setHmWork(typeof d.hmWork==="string"?d.hmWork:"");setNote(typeof d.note==="string"?d.note:"");setLines(d.lines);setRestored(true);
        }else sessionStorage.removeItem(draftKey);
      }
    }catch{/* Unavailable or invalid session storage must not block the input form. */}
    setDraftReady(true);
  },[draftKey]);
  useEffect(()=>{
    if(!draftReady)return;
    try{
      if(cn||mechanicIds.length||legacyDraftMechanic||hmWork||note||lines.some(l=>l.komponen||l.problem)||hm)sessionStorage.setItem(draftKey,JSON.stringify({jenis,cn,tanggal,hm,mechanicIds,legacyDraftMechanic,hmWork,note,lines,savedAt:Date.now()}));
      else sessionStorage.removeItem(draftKey);
    }catch{/* Draft persistence is optional; keep the current form state. */}
  },[draftReady,draftKey,jenis,cn,tanggal,hm,mechanicIds,legacyDraftMechanic,hmWork,note,lines]);
  function discardDraft(){
    try{sessionStorage.removeItem(draftKey);}catch{/* Clear the visible form even if session storage is unavailable. */}
    setRestored(false);setCn("");setTanggal(data.today);setHm("");setErrors({});setMechanicIds([]);setLegacyDraftMechanic("");setHmWork("");setNote("");setLines([{komponen:"",problem:""}]);
  }

  useEffect(() => {
    if (search.edit == null) return;
    setEditing(data.events.find((event) => event.id === search.edit) ?? null);
  }, [search.edit, data.events]);

  const lastHm = cn ? lastHmBefore(data.events, cn, tanggal) : null;
  const parsedHm = parseWholeHm(hm);
  const hmProblem = parsedHm.kind==="invalid" ? WHOLE_HM_MESSAGE : cn && parsedHm.kind==="valid"
    ? hmIssues(data.events.filter((event) => event.cn === cn), tanggal, parsedHm.value)
    : null;
  const hmDrop = cn && parsedHm.kind==="valid" && lastHm && parsedHm.value < lastHm.hm ? lastHm : null;
  const incompleteHm = jenis==="GANTI KOMPONEN" && parsedHm.kind==="empty";
  const units = data.units.filter((unit) => unit.status === "Aktif");
  const hasDraft = Boolean(cn || mechanicIds.length || legacyDraftMechanic || hmWork || note || hm || lines.some(l=>l.komponen||l.problem) || lines.length>1 || tanggal!==data.today);
  const filledLines = lines.filter((line) => line.komponen && line.problem).length;
  const components = data.components.filter((item) => item.status === "Aktif");
  const backlogUnit=cn||recentReplacement?.cn||"";
  const replacedParts=new Set([...(recentReplacement?.cn===backlogUnit?recentReplacement.parts:[]),...(jenis==="GANTI KOMPONEN"&&cn===backlogUnit?lines.map(l=>l.komponen):[])]);
  const backlogParts=components.filter(c=>!replacedParts.has(c.nama)).map(c=>({value:c.nama,label:c.nama}));
  const needle = find.trim().toLowerCase();
  const unitSection = new Map(data.units.map((unit) => [unit.cn, sectionOf(unit)]));
  const filteredEvents = [...data.events]
    .reverse()
    .filter((event) => matchesSections(unitSection.get(event.cn) ?? "Section belum diisi", selectedSections))
    .filter((event) => event.jenis === jenis)
    .filter((event) => !needle || `${event.cn} ${event.komponen ?? ""} ${event.problem ?? ""} ${event.mechanicNameDisplay ?? event.mechanicName ?? ""} ${event.note??""}`.toLowerCase().includes(needle));
  const pageCount = Math.max(1, Math.ceil(filteredEvents.length / perPage));
  const currentPage = Math.min(page, pageCount);
  const start = filteredEvents.length ? (currentPage - 1) * perPage + 1 : 0;
  const end = Math.min(currentPage * perPage, filteredEvents.length);
  const recent = filteredEvents.slice(start ? start - 1 : 0, end);

  const missing: string[] = [];
  if (!cn) missing.push("pilih unit (CN)");
  if (jenis === "UPDATE HM" && parsedHm.kind==="empty") missing.push("isi HM");
  if (jenis === "GANTI KOMPONEN") {
    if (!mechanicIds.length) missing.push("pilih mekanik");
    if (lines.some((line) => !line.komponen)) missing.push("pilih part");
    if (lines.some((line) => !line.problem)) missing.push("pilih jenis pekerjaan");
  }
  const existingHm=jenis==="UPDATE HM"?data.events.find(e=>e.cn===cn&&e.tanggal===tanggal&&e.jenis==="UPDATE HM"):undefined;
  const incomplete = missing.length > 0;

  function validate(): { errors: FieldErrors; firstField: string | null } {
    const next: FieldErrors = {};
    let firstField: string | null = null;
    const mark = (fieldId: string) => { if (!firstField) firstField = fieldId; };
    if (!cn) { next.cn = "Pilih Kode unit (CN) dulu."; mark("input-cn"); }
    else if (!units.some((unit) => unit.cn === cn)) { next.cn = "Unit ini tidak ada di daftar unit status aktif. Pilih unit lain."; mark("input-cn"); }
    if (hmProblem) { next.hm=hmProblem; mark("input-hm"); }
    else if (jenis === "UPDATE HM" && parsedHm.kind==="empty") { next.hm = "Isi angka HM dari meter sekarang."; mark("input-hm"); }
    if(jenis==="UPDATE HM"&&hmWork&&legacyDraftMechanic){next.mechanic="Pilih ulang mekanik berdasarkan NRP atau abaikan nama draf lama.";mark("input-hm-mechanic");}
    if (jenis === "GANTI KOMPONEN") {
      if (!mechanicIds.length) { next.mechanic = "Pilih minimal satu nama mekanik."; mark("input-mechanic"); }
      const seen = new Map<string, number>();
      next.lines = lines.map((line, index) => {
        const lineErrors: LineErrors = {};
        if (!line.komponen) { lineErrors.komponen = "Pilih part."; mark(`input-line-${index}-komponen`); }
        else if (!components.some((item) => item.nama === line.komponen)) { lineErrors.komponen = "Part ini tidak ada di daftar part status aktif. Pilih part lain."; mark(`input-line-${index}-komponen`); }
        else if (seen.has(line.komponen)) { lineErrors.komponen = `Part ini sudah dipilih di baris ${(seen.get(line.komponen) ?? 0) + 1}. Pilih part lain.`; mark(`input-line-${index}-komponen`); }
        else seen.set(line.komponen, index);
        if (!line.problem) { lineErrors.problem = "Pilih jenis pekerjaan."; mark(`input-line-${index}-problem`); }
        else if (!data.problems.some((item) => item.nama === line.problem)) { lineErrors.problem = "Jenis pekerjaan ini tidak ada di daftar. Pilih yang lain."; mark(`input-line-${index}-problem`); }
        return lineErrors;
      });
      if (next.lines.every((line) => !line.komponen && !line.problem)) delete next.lines;
    }
    return { errors: next, firstField };
  }

  async function submit(ackMissingHm=false) {
    if (busy) return;
    const check = validate();
    setErrors(check.errors);
    if (check.firstField) {
      focusField(check.firstField);
      return;
    }
    if(incompleteHm&&!ackMissingHm){setConfirmMissingHm(true);return;}
    setConfirmMissingHm(false);
    setBusy(true);
    setFailure(null);
    let thrown: Failure | null = null;
    const result = await saveInput({
      data: {
        site,
        jenis,
        cn,
        tanggal,
        hm: parsedHm.value,
        ackMissingHm: incompleteHm&&ackMissingHm,
        lines: jenis === "GANTI KOMPONEN" ? lines : [],
        mechanicIds: jenis === "GANTI KOMPONEN"||hmWork ? mechanicIds : [],
        note,
        ...(jenis==="UPDATE HM"?{problem:hmWork||null}:{}),
      },
    }).catch((err: unknown) => {
      thrown = failureOf(err);
      return { ok: false as const, message: thrown.text };
    });
    if (!result.ok) {
      setBusy(false);
      setFailure(thrown ?? { title: "Belum bisa disimpan", text: result.message });
      return;
    }
    if(jenis==="GANTI KOMPONEN"){
      setRecentReplacement({cn,parts:lines.map(l=>l.komponen)});
      setSavedEventIds(result.savedEvents);
    }else setSavedEventIds([]);
    discardDraft();
    setLines([{ komponen: "", problem: "" }]);
    setMechanicIds([]);setLegacyDraftMechanic("");
    try{await syncAfterMutation(router,"Catatan tersimpan.");}
    finally{setBusy(false);}
  }

  return (
    <BentoGrid layout="workspace" className="entry-layout">
      <section className="entry-form lg:col-span-6 xl:col-span-5 flex min-w-0 flex-col rounded-2xl border border-line bg-card p-2.5 sm:p-3">
        <div className="shrink-0 border-b border-line pb-2.5">
          <PageHeader icon={PageIcon} title="Catat"
            description="" actions={<Link to="/planning-service" search={{catat:1,unit:cn||undefined}} className={buttonClass("secondary")}>Catat PS</Link>} />
        </div>
        <div className="min-w-0 space-y-2 pt-2">
        <CatatBacklogFollowup site={site} eventIds={savedEventIds}/>
        <p className="rounded-xl border border-line bg-soft/50 px-2.5 py-1.5 text-xs leading-relaxed text-ink/75"><strong className="text-ink">HM = jam kerja mesin · CN = kode unit.</strong></p>
        {restored ? <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5 text-xs"><span className="min-w-0 flex-1 basis-40">Draf dipulihkan. Periksa kembali.</span><button type="button" className="inline-flex min-h-9 shrink-0 items-center rounded-lg px-2 font-semibold text-steel hover:bg-card" onClick={()=>setConfirmDiscard(true)}>Hapus draf</button></div> : null}
        {failure ? (
          <Alert tone="danger" title={failure.title} className="mt-2">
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
          onChange={(value) => { setJenis(value); setMechanicIds([]);setLegacyDraftMechanic("");setErrors({}); setPage(1); }}
        />
        <div className="grid min-w-0 items-start gap-2 md:grid-cols-2 md:[&>*:only-child]:col-span-2 lg:grid-cols-1 lg:[&>*:only-child]:col-span-1">
        <SectionCard title="Unit dan HM" className="h-auto">
          <div className="flex min-h-0 flex-1 flex-col space-y-2">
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
              <Field label={jenis === "UPDATE HM" ? "HM meter saat dicatat *" : "HM ganti (opsional)"}>
                <Input
                  className={hmProblem || errors.hm ? "border-danger" : undefined}
                  inputMode="numeric"
                  placeholder="Angka HM"
                  aria-invalid={hmProblem || errors.hm ? true : undefined}
                  aria-describedby={errors.hm ? "hm-note input-hm-error" : "hm-note"}
                  value={hm}
                  onChange={(event) => {
                    setHm(event.target.value);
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
                          : "Pilih unit. Jika HM tidak tersedia, catatan dapat disimpan sebagai riwayat belum lengkap."
                        : lastHm
                          ? `HM terakhir ${formatHm(lastHm.hm)} (${formatDate(lastHm.tanggal)}). Isi HM aktual.${jenis === "GANTI KOMPONEN" ? " HM kosong: riwayat tersimpan, umur/jadwal belum tersedia." : ""}`
                          : `Belum ada HM unit ini. Isi HM aktual.${jenis === "GANTI KOMPONEN" ? " HM kosong: riwayat tersimpan, umur/jadwal belum tersedia." : ""}`}
                </span>
              </p>
            </div>
          </FormGrid>
          </div>
        {existingHm?<div className="rounded-lg border border-line bg-soft p-2 text-xs space-y-1"><p>HM tanggal ini sudah ada. Lengkapi pekerjaan melalui catatan tersebut.</p><Button variant="secondary" size="sm" onClick={()=>setEditing(existingHm)}>Ubah catatan HM</Button></div>:null}
        </SectionCard>
        {jenis==="UPDATE HM"?<SectionCard title="Pekerjaan dan catatan" className="h-auto">
          <Picker label="Jenis pekerjaan (opsional)" value={hmWork} options={[{value:"",label:"Catat HM saja"},...data.problems.map(item=>({value:item.nama,label:item.nama,hint:item.workCategory?.label??"Belum berkategori"}))]} onChange={v=>{setHmWork(v);if(!v){setMechanicIds([]);setLegacyDraftMechanic("");}}}/>
          {!data.problems.some(item=>item.workCategory?.code==="pi")?<Link to="/master" search={{tab:"problem"}} className="text-xs font-medium text-steel hover:underline">PI belum ada? Tambah pekerjaan di Master</Link>:null}
          {legacyDraftMechanic?<p className="text-xs text-muted">Draf lama: {legacyDraftMechanic}. Pilih ulang berdasarkan NRP. <Button variant="secondary" size="sm" onClick={()=>{setLegacyDraftMechanic("");setErrors(old=>({...old,mechanic:undefined}));}}>Abaikan nama draf</Button></p>:null}
          {hmWork?<div id="input-hm-mechanic"><MechanicPicker label="Mekanik (opsional)" value={mechanicIds} onChange={ids=>{setMechanicIds(ids);setLegacyDraftMechanic("");setErrors(old=>({...old,mechanic:undefined}));}}/><FieldError id="input-hm-mechanic-error" message={errors.mechanic}/></div>:null}
          <Field label="Catatan (opsional)"><Textarea maxLength={1000} value={note} onChange={e=>setNote(e.target.value)} placeholder="Contoh: PI, kondisi AC normal"/></Field>
        </SectionCard>:null}
          {jenis === "GANTI KOMPONEN" && (
            <SectionCard title="Mekanik dan part" description="Nama mekanik ini berlaku untuk semua baris part." className="h-auto">
            <div className="flex min-h-0 flex-1 flex-col space-y-2">
              <div id="input-mechanic" className="min-w-0" role="group" aria-label="Nama mekanik *">
                <MechanicPicker label="Nama mekanik *" value={mechanicIds} onChange={(value) => { setMechanicIds(value);setLegacyDraftMechanic(""); setErrors((old) => ({ ...old, mechanic: undefined })); }} />
                {legacyDraftMechanic?<p className="text-xs text-muted">Draf lama: {legacyDraftMechanic}. Pilih ulang berdasarkan NRP.</p>:null}
                <FieldError id="input-mechanic-error" message={errors.mechanic} />
              </div>
              {lines.map((line, index) => (
                <div key={index} className="min-w-0 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5"><FormGrid className="grid-cols-2 items-start gap-2 [&_[data-slot=field-label]]:flex [&_[data-slot=field-label]]:min-h-[2.3rem] [&_[data-slot=field-label]]:items-end">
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
                      label="Jenis pekerjaan *"
                      value={line.problem}
                      placeholder="Pilih pekerjaan"
                      options={data.problems.map((item) => ({ value: item.nama, label: item.nama, hint:item.workCategory?.label??"Belum berkategori" }))}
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
                      <span className="flex min-w-0 items-center truncate rounded-xl border border-line bg-card px-2.5 py-1.5 text-xs text-muted" title={line.komponen || `Baris part ${index + 1}`}>Baris {index + 1}{line.komponen ? ` · ${line.komponen}` : ""}</span>
                      <Button variant="dangerSoft" size="sm" className="w-full justify-center px-2" aria-label={`Hapus baris part ${index + 1}`} title={`Hapus baris part ${index + 1}`} onClick={() => { setLines(lines.filter((_, i) => i !== index)); setErrors((old) => ({ ...old, lines: undefined })); }}>
                        <Trash2 className="size-4 shrink-0" aria-hidden="true" /> Hapus baris
                      </Button>
                    </div>
                  )}
                </div>
              ))}
              <div className="mt-auto grid grid-cols-2 items-stretch gap-2 pt-1">
                <span className="flex min-h-9 min-w-0 items-center justify-center truncate rounded-xl border border-line bg-soft/50 px-2.5 py-1.5 text-xs text-muted" title={`${lines.length} baris part, tanggal sama`}>{filledLines}/{lines.length} baris lengkap</span>
                <Button variant="secondary" className="w-full justify-center px-2" aria-label="Tambah part, tanggal sama" title="Tambah baris part, satu tanggal dan mekanik" onClick={() => setLines([...lines, { komponen: "", problem: "" }])}>
                  <Plus className="size-4 shrink-0" aria-hidden="true" /> Tambah part
                </Button>
              </div>
            <Field label="Catatan (opsional)"><Textarea maxLength={1000} value={note} onChange={e=>setNote(e.target.value)} placeholder="Catatan pekerjaan"/></Field>
            </div>
            </SectionCard>
          )}
        </div>
          <CatatBacklogRequest key={backlogUnit} cn={backlogUnit} parts={backlogParts}/>
          <details className="group rounded-xl border border-line bg-soft/50">
            <summary className="flex min-h-11 cursor-pointer md:min-h-10 list-none items-center justify-between gap-2 px-2.5 text-xs font-semibold text-steel [&::-webkit-details-marker]:hidden"><span className="inline-flex min-w-0 items-center gap-1.5"><FileSpreadsheet className="size-4 shrink-0" aria-hidden="true" /><span className="truncate">Impor / unduh Excel</span></span><ChevronDown className="size-4 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden="true" /></summary>
            <div className="border-t border-line p-2.5"><ExcelBar parts={data.parts} events={data.events} today={data.today} secondary /></div>
          </details>
          <HistoricalReconciliation today={data.today}/>
        </div>
        {incomplete ? <p role="status" className="mt-1.5 shrink-0 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5 text-xs leading-relaxed text-muted">Lengkapi {missing.join(", ")}.</p> : null}
        <ConfirmDialog open={confirmMissingHm} onOpenChange={setConfirmMissingHm} title="Simpan ganti part tanpa HM?" description="Catatan disimpan sebagai riwayat belum lengkap. Umur dan jadwal part terkait tidak dapat dihitung sampai HM asli diisi." confirmLabel="Simpan tanpa HM" tone="primary" loadingText="Menyimpan…" busy={busy} onConfirm={()=>void submit(true)}/>
        <ConfirmDialog open={confirmDiscard} onOpenChange={setConfirmDiscard} title="Hapus draf?" description="Isian yang belum disimpan akan hilang. Riwayat catatan tetap tersimpan." confirmLabel="Hapus draf" onConfirm={()=>{discardDraft();setConfirmDiscard(false);}}/>
        <FormActions className="entry-save-bar mt-1.5 grid shrink-0 grid-cols-2 items-stretch gap-1.5 rounded-2xl border border-line bg-card p-2.5 [&_button]:w-full [&_button]:justify-center">
          <Button variant="secondary" disabled={busy||!hasDraft} onClick={()=>setConfirmDiscard(true)}>
            Hapus draf
          </Button>
          <Button variant="primary" loading={busy} disabled={Boolean(hmProblem)||!!existingHm} aria-disabled={incomplete || undefined} className={incomplete ? "opacity-50 saturate-50" : undefined} aria-label={incomplete ? `Simpan catatan, lengkapi dulu: ${missing.join(", ")}` : "Simpan catatan"} title={incomplete ? `Lengkapi dulu: ${missing.join(", ")}` : "Simpan catatan"} onClick={() => void submit()}>
            Simpan catatan
          </Button>
        </FormActions>
      </section>
      <section className="entry-history lg:col-span-6 xl:col-span-7 flex h-auto min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-card">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line px-2.5 py-1.5 sm:px-3">
          <h2 className="min-w-0 truncate text-[15px] font-semibold">{jenis === "UPDATE HM" ? "Daftar catatan HM" : "Riwayat catatan ganti"}</h2>
          <Badge tone={activityBadgeTone(jenis)} className="tabular-nums">{`${filteredEvents.length.toLocaleString("id-ID")} ${jenis === "UPDATE HM" ? "catatan HM" : "catatan ganti part"}`}</Badge>
        </div>
        <div className="shrink-0 border-b border-line px-2.5 py-2 sm:px-3">
          <Toolbar className="[&_[data-slot='field-label']]:sr-only [&_[data-slot='field']]:space-y-0 [&_[data-slot='field']>button]:!mt-0" filters={<SectionMultiPicker value={selectedSections} options={sectionOptions(data.units)} onChange={(value) => { setSelectedSections(value); setPage(1); }} />} search={
            <label className="relative block min-w-0">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 shrink-0 -translate-y-1/2 text-muted" aria-hidden="true" />
              <Input className="pl-9" type="search" aria-label="Cari catatan" placeholder="Cari unit, part, atau mekanik…" value={find} onChange={(event) => { setFind(event.target.value); setPage(1); }} />
            </label>
          } />
        </div>
        <ul ref={gridRef} className="entry-history-list compact-record-grid gap-1.5 bg-soft/50 p-2.5 sm:p-3">
          {recent.map((event) => (
            <li key={event.id} className="min-w-0">
              <ListRow onOpen={() => setDetail(event)} openLabel={`Lihat detail catatan ${event.cn} ${formatDate(event.tanggal)}`}
                title={<span className="font-mono">{event.cn}</span>}
                meta={<span title={`${formatDate(event.tanggal)} · ${event.jenis === "UPDATE HM" ? "Catat HM" : event.komponen ?? ""}${event.jenis === "GANTI KOMPONEN" ? ` · Mekanik: ${(event.mechanicNameDisplay ?? event.mechanicName) || "Belum dicatat"}` : ""}`}>
                  <span className="whitespace-nowrap tabular-nums">{formatDate(event.tanggal)}</span> · {event.jenis === "UPDATE HM" ? "Catat HM" : displayPartName(event.komponen ?? "")}
                </span>}
                value={event.hm == null ? undefined : formatHm(event.hm)+" HM"}
                metaDetail={event.jenis==="GANTI KOMPONEN"||event.problem?<div className="space-y-0.5 text-[11px]"><p className="truncate" title={event.problem||"Jenis pekerjaan belum diisi"}>Pekerjaan | {event.problem||"Belum diisi"}</p><p className="truncate" title={(event.mechanicNameDisplay??event.mechanicName)||"Mekanik belum dicatat"}>Mekanik | {(event.mechanicNameDisplay??event.mechanicName)||"Belum dicatat"}</p></div>:undefined}
                valueLabel={event.hm == null ? undefined : "HM tercatat"}
                badge={<span className="record-status-with-icon"><BadgeGroup align="end">
                  <Badge className="shrink-0" tone={activityBadgeTone(event.jenis)} title={event.jenis === "UPDATE HM" ? "Catatan angka HM" : "Ganti part"}>{event.jenis === "UPDATE HM" ? "HM" : "Ganti part"}</Badge>
                  {event.hm == null ? <Badge className="shrink-0" tone="warning" title="HM belum diisi · umur part belum dapat dihitung">HM belum diisi</Badge> : null}
                  </BadgeGroup><ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true" />
                </span>}
              />
            </li>
          ))}
          {!recent.length ? (
            <li className="col-span-full">
              {needle || selectedSections.length ? (
                <EmptyState compact title="0 catatan sesuai filter."
                  message="Ubah pencarian atau Section."
                  action={{ label: "Atur ulang filter", onClick: () => { setFind(""); setSelectedSections([]); setPage(1); } }} />
              ) : (
                <EmptyState compact title={jenis === "UPDATE HM" ? "Belum ada catatan HM." : "Belum ada catatan ganti."}
                  message="Buat lewat form di samping." />
              )}
            </li>
          ) : null}
        </ul>
        <div className="grid min-w-0 grid-cols-1 sm:grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5 px-2.5 py-2 sm:px-3 [&_[data-slot=page-controls]]:w-full [&_[data-slot=page-controls]]:justify-end shrink-0 border-t border-line bg-card">
          <p className="text-xs tabular-nums text-muted" aria-live="polite">{start.toLocaleString("id-ID")}–{end.toLocaleString("id-ID")} dari {filteredEvents.length.toLocaleString("id-ID")} catatan</p>
          <PageControls page={currentPage} pageCount={pageCount} perPage={perPage} sizes={sizes} noun="Kartu"
            onPage={setPage} onPerPage={(size) => { setPerPage(size); setPage(1); }} />
        </div>
      </section>
      <Modal open={detail !== null} title={detail ? `Detail catatan · ${detail.cn}` : "Detail catatan"}
        description={detail ? `${formatDate(detail.tanggal)} · ${detail.jenis === "UPDATE HM" ? "Catat HM" : "Ganti part"}` : undefined}
        onClose={() => setDetail(null)}>
        {detail ? (
          <div className="space-y-2">
            <dl className="summary-facts-grid gap-1.5 text-sm">
              {([
                ["Unit", detail.cn],
                ["Tanggal", formatDate(detail.tanggal)],
                ["Jenis", detail.jenis === "UPDATE HM" ? "Catat HM" : "Ganti part"],
                ["Part", detail.jenis === "UPDATE HM" ? "-" : displayPartName(detail.komponen || "-")],
                ["Jenis pekerjaan", detail.problem || (detail.jenis==="UPDATE HM"?"Catat HM saja":"Belum dicatat")],
                ["HM unit", detail.hm == null ? "Belum diisi" : `${formatHm(detail.hm)} HM`],
                ["Mekanik", (detail.mechanicNameDisplay ?? detail.mechanicName) || "—"],
                ["Site", data.site.nama],
              ] as [string, string][]).map(([label, value]) => (
                <div key={label} data-popup-wide={popupFactWide(label, value) || undefined} className="fact-tile">
                  <dt className="truncate">{label}</dt>
                  <dd className="detail-value" title={value} tabIndex={value.length>60?0:undefined}>{value}</dd>
                </div>
              ))}
            </dl>
            {detail.note?<div className="rounded-lg border border-line p-2 text-sm"><p className="text-xs font-semibold text-muted">Catatan</p><p className="whitespace-pre-wrap break-words">{detail.note}</p></div>:null}
            {detail.hm==null?<p className="text-xs text-muted">Catatan belum lengkap. {detail.jenis==="GANTI KOMPONEN"?"Umur dan jadwal part belum dapat dihitung.":"Tidak digunakan sebagai angka HM."} Isi hanya jika HM asli tersedia.</p>:null}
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
            await navigate({ search: {}, replace: true }).catch(()=>undefined);
            return syncAfterMutation(router);
          }}
        />
      )}
    </BentoGrid>
  );
}
