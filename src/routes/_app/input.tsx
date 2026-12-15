import { MechanicPicker } from "@/components/mechanic-picker";
import { ClipboardPenLine as PageIcon, Info, CircleAlert, Plus, Search } from "lucide-react";
import { RowAction } from "@/components/row-action";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { PageControls } from "@/components/ui/page-controls";
import { useEffect, useState } from "react";
import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { Field, Picker } from "@/components/ui";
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
      <PageHeader icon={PageIcon} eyebrow="Data entry / Maintenance" title="Catat"
        description="Akun ini hanya bisa melihat data site ini. Mencatat dan impor Excel khusus admin site." />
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
    <div className="grid min-w-0 items-start gap-2.5 lg:h-full lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-stretch xl:gap-3">
      <section className="flex min-w-0 flex-col rounded-2xl border border-line bg-card p-3 sm:p-3.5 lg:min-h-0 lg:overflow-hidden">
        <div className="shrink-0 border-b border-line pb-3">
          <div className="mb-1.5 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-steel"><PageIcon className="h-3.5 w-3.5" aria-hidden="true" /> Data entry / Maintenance</div>
          <h1 className="text-xl font-bold tracking-tight text-ink sm:text-2xl">Catat</h1>
          <p className="mt-1 text-xs leading-relaxed text-muted sm:text-sm">Catat ganti part atau pembacaan HM unit. Periksa kembali HM sebelum menyimpan.</p>
        </div>
        <div className="min-w-0 flex-1 space-y-3 pt-3 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:pr-2">
        {restored ? <div className="flex items-center justify-between gap-2 rounded-lg border border-line bg-soft p-2 text-xs"><span>Draft sebelumnya dipulihkan. Periksa sebelum menyimpan.</span><button type="button" className="font-semibold text-steel" onClick={discardDraft}>Hapus draft</button></div> : null}
        {failure ? (
          <Alert tone="danger" title={failure.title} className="mt-3">
            {failure.text}
          </Alert>
        ) : null}
        <SegmentedControl
          label="Jenis catatan"
          value={jenis}
          options={[
            { value: "GANTI KOMPONEN", label: "Ganti Part" },
            { value: "UPDATE HM", label: "Catat angka HM" },
          ]}
          onChange={(value) => { setJenis(value); setErrors({}); }}
        />
        <div className="space-y-3">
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
          <div className="grid min-w-0 gap-3 min-[460px]:grid-cols-2">
            <DatePicker label="Tanggal" value={tanggal} max={data.today} onChange={setTanggal} />
            <div id="input-hm" className="min-w-0">
              <Field label={jenis === "UPDATE HM" ? "Angka HM unit *" : "Angka HM unit (boleh kosong)"}>
                <Input
                  className={hmProblem || errors.hm ? "border-danger" : undefined}
                  inputMode="numeric"
                  placeholder="Angka di meter sekarang"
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
                className={`mt-1.5 flex min-h-4 items-start gap-1 text-[11px] leading-4 ${hmProblem || hmDrop ? "font-medium text-danger" : "text-muted"}`}
              >
                {hmProblem || hmDrop
                  ? <CircleAlert className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  : <Info className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                <span>
                  {hmProblem
                    ? hmProblem
                    : hmDrop
                      ? `HM lebih kecil dari ${formatHm(hmDrop.hm)} (${formatDate(hmDrop.tanggal)}). Periksa angkanya.`
                      : !cn
                        ? jenis === "UPDATE HM"
                          ? "Pilih unit dulu, lalu isi angka di meter sekarang."
                          : "Pilih unit dulu. HM boleh kosong bila belum dibaca."
                        : lastHm
                          ? `HM terakhir ${formatHm(lastHm.hm)} (${formatDate(lastHm.tanggal)}). Isi angka di meter sekarang.${jenis === "GANTI KOMPONEN" ? " Boleh dikosongkan bila belum dibaca." : ""}`
                          : `Belum ada catatan HM untuk unit ini. Isi angka di meter sekarang.${jenis === "GANTI KOMPONEN" ? " Boleh dikosongkan bila belum dibaca." : ""}`}
                </span>
              </p>
            </div>
          </div>
          {jenis === "GANTI KOMPONEN" && (
            <div className="space-y-2.5">
              <div id="input-mechanic" className="min-w-0" role="group" aria-label="Nama mekanik *">
                <span className="mb-1.5 block text-sm text-muted">Nama mekanik *</span>
                <MechanicPicker value={mechanicName} onChange={(value) => { setMechanicName(value); setErrors((old) => ({ ...old, mechanic: undefined })); }} />
                <FieldError id="input-mechanic-error" message={errors.mechanic} />
              </div>
              <p className="text-xs text-muted">Nama mekanik berlaku untuk semua part dalam satu pencatatan.</p>
              {lines.map((line, index) => (
                <div key={index} className="grid min-w-0 gap-3 rounded-xl border border-line bg-soft/40 p-3 min-[460px]:grid-cols-2">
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
                  {lines.length > 1 && (
                    <Button variant="dangerSoft" size="sm" className="justify-self-start" onClick={() => { setLines(lines.filter((_, i) => i !== index)); setErrors((old) => ({ ...old, lines: undefined })); }}>
                      Hapus baris ini
                    </Button>
                  )}
                </div>
              ))}
              <Button variant="secondary" fullOnMobile onClick={() => setLines([...lines, { komponen: "", problem: "" }])}>
                <Plus className="h-4 w-4" aria-hidden="true" /> Tambah part (tanggal sama)
              </Button>
            </div>
          )}
          <p className="text-xs text-muted">
            Site: <span className="font-semibold text-ink">{data.site.nama}</span>
          </p>
          <div className="flex flex-col gap-2 border-t border-line pt-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[11px] leading-relaxed text-muted">Periksa HM dan part sebelum menyimpan.</p>
            <Button variant="primary" fullOnMobile className="min-h-10" loading={busy} disabled={Boolean(hmProblem)} onClick={() => void submit()}>
              Simpan catatan
            </Button>
          </div>
          <details className="group rounded-xl border border-line bg-soft/30">
            <summary className="flex min-h-10 cursor-pointer items-center justify-between gap-2 px-3 text-xs font-semibold text-steel">Impor & ekspor Excel <span className="text-muted group-open:rotate-180">⌄</span></summary>
            <div className="border-t border-line p-3"><ExcelBar parts={data.parts} events={data.events} today={data.today} secondary /></div>
          </details>
        </div>
        </div>
      </section>
      <section className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-card lg:h-full lg:min-h-0">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2.5 sm:px-4">
          <h2 className="text-sm font-bold">Daftar catatan</h2>
          <span className="text-xs tabular-nums text-muted">{needle ? `${filteredEvents.length.toLocaleString("id-ID")} hasil pencarian` : `${data.events.length.toLocaleString("id-ID")} catatan`}</span>
        </div>
        <div className="shrink-0 border-b border-line px-3 py-2 sm:px-4">
          <label className="relative block min-w-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <Input className="pl-9" type="search" aria-label="Cari catatan" placeholder="Cari unit, part, atau mekanik" value={find} onChange={(event) => { setFind(event.target.value); setPage(1); }} />
          </label>
        </div>
        <ul className="min-h-0 divide-y divide-line lg:flex-1 lg:overflow-y-auto lg:overscroll-contain">
          {recent.map((event) => (
            <li
              key={event.id}
              className="flex min-w-0 cursor-pointer items-center gap-2.5 px-3 py-2.5 even:bg-soft/45 hover:bg-soft sm:gap-3 sm:px-4"
              onClick={() => setEditing(event)}
            >
              <div className="min-w-0 flex-1">
                <p className="font-mono text-xs font-semibold text-ink sm:text-sm">{event.cn}</p>
                <p className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] leading-relaxed text-muted sm:text-xs">
                  <span className="whitespace-nowrap">{formatDate(event.tanggal)}</span>
                  {event.hm == null ? (
                    <Badge tone="warning">HM belum diisi</Badge>
                  ) : (
                    <span className="whitespace-nowrap tabular-nums">HM {formatHm(event.hm)}</span>
                  )}
                  <span className="min-w-0 truncate">{event.jenis === "UPDATE HM" ? "Catatan angka HM" : event.komponen}</span>
                  {event.jenis === "GANTI KOMPONEN" ? <span className="min-w-0 break-words">Mekanik: {(event.mechanicNameDisplay ?? event.mechanicName) || "Belum dicatat"}</span> : null}
                </p>
              </div>
              <RowAction
                kind="edit"
                className="shrink-0"
                aria-label={`Ubah catatan ${event.cn} ${formatDate(event.tanggal)}`}
                onClick={(click) => {
                  click.stopPropagation();
                  setEditing(event);
                }}
              />
            </li>
          ))}
          {!recent.length ? (
            <li className="p-3"><EmptyState compact message="Tidak ada catatan yang sesuai pencarian." /></li>
          ) : null}
        </ul>
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-line bg-card px-3.5 py-3 sm:px-4">
          <p className="text-xs tabular-nums text-muted" aria-live="polite">{start.toLocaleString("id-ID")}–{end.toLocaleString("id-ID")} dari {filteredEvents.length.toLocaleString("id-ID")} catatan</p>
          <PageControls page={currentPage} pageCount={pageCount} perPage={perPage}
            onPage={setPage} onPerPage={(size) => { setPerPage(size); setPage(1); }} />
        </div>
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
