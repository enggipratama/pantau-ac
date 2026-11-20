import { ClipboardPenLine as PageIcon, Info, CircleAlert, ChevronLeft, ChevronRight, Plus, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { Field, Picker } from "@/components/ui";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { DatePicker } from "@/components/date-picker";
import { Button, SegmentedControl } from "@/components/button";
import { Alert } from "@/components/alert";
import { buttonClass } from "@/lib/button-style";
import { showToast } from "@/lib/toast";
import { ExcelBar } from "@/components/excel-bar";
import { adminErrorMessage, useIsAdmin, useSiteKode, useSnapshot } from "@/lib/role";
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
/** A failed save: network/session problems vs the server refusing the data. */
type Failure = { title: string; text: string };

function failureOf(err: unknown): Failure {
  const text = adminErrorMessage(err);
  return text.startsWith("Gagal tersimpan") ? { title: "Gagal tersimpan, coba lagi", text: "Periksa sinyal lalu tekan Simpan lagi. Isian tidak hilang." } : { title: "Tidak bisa disimpan", text };
}

function InputPage() {
  // Catat needs write access to the active site; the server re-checks (403).
  return useIsAdmin() ? <InputForm /> : <GuestInput />;
}

function GuestInput() {
  return (
    <div className="max-w-xl space-y-3">
      <p className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-steel"><PageIcon className="h-4 w-4" aria-hidden="true" /> Data entry / Maintenance</p>
        <h1 className="text-xl font-bold tracking-tight sm:text-[1.35rem]">Catat</h1>
      <p className="text-sm text-pretty text-muted">Akun ini hanya bisa melihat data site ini. Mencatat dan impor Excel khusus admin site.</p>
    </div>
  );
}

function InputForm() {
  const data = useSnapshot();
  const site = useSiteKode();
  const search = Route.useSearch();
  const router = useRouter();
  const navigate = useNavigate({ from: "/input" });
  const [jenis, setJenis] = useState<"GANTI KOMPONEN" | "UPDATE HM">("GANTI KOMPONEN");
  const [cn, setCn] = useState("");
  const [tanggal, setTanggal] = useState(data.today);
  const [hm, setHm] = useState("");
  // HM typed by hand wins; otherwise the field follows the unit's last known HM.
  const [hmTouched, setHmTouched] = useState(false);
  const [mechanicName, setMechanicName] = useState("");
  const [lines, setLines] = useState<Line[]>([{ komponen: "", problem: "" }]);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<EventRec | null>(null);
  const [find, setFind] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(12);

  useEffect(() => {
    if (search.edit == null) return;
    setEditing(data.events.find((event) => event.id === search.edit) ?? null);
  }, [search.edit, data.events]);

  const lastHm = cn ? lastHmBefore(data.events, cn, tanggal) : null;
  const lastHmValue = lastHm?.hm ?? null;
  useEffect(() => {
    if (hmTouched) return;
    setHm(lastHmValue == null ? "" : String(lastHmValue));
  }, [lastHmValue, hmTouched]);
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
    .filter((event) => !needle || `${event.cn} ${event.komponen ?? ""} ${event.problem ?? ""} ${event.mechanicName ?? ""}`.toLowerCase().includes(needle));
  const pageCount = Math.max(1, Math.ceil(filteredEvents.length / perPage));
  const currentPage = Math.min(page, pageCount);
  const start = filteredEvents.length ? (currentPage - 1) * perPage + 1 : 0;
  const end = Math.min(currentPage * perPage, filteredEvents.length);
  const recent = filteredEvents.slice(start ? start - 1 : 0, end);

  async function submit() {
    if (busy) return;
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
    setHmTouched(false);
    setLines([{ komponen: "", problem: "" }]);
    if (jenis === "GANTI KOMPONEN") setMechanicName("");
    showToast("Tersimpan. Daftar pantau sudah ikut berubah.");
    await router.invalidate();
  }

  return (
    <div className="grid min-w-0 items-start gap-3 lg:h-full lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-stretch xl:gap-4">
      <section className="flex min-w-0 flex-col rounded-2xl border border-line bg-card p-3.5 shadow-sm sm:p-4 lg:min-h-0 lg:overflow-hidden">
        <div className="shrink-0 border-b border-line pb-3">
          <h1 className="text-xl font-bold tracking-tight">Catat</h1>
          <p className="mt-1 text-xs leading-relaxed text-muted">Catat ganti part atau pembacaan HM unit. Periksa kembali HM sebelum menyimpan.</p>
        </div>
        <div className="min-w-0 flex-1 space-y-4 pt-4 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:pr-2">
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
          onChange={setJenis}
        />
        <div className="space-y-3">
          <Picker
            label="CN unit"
            value={cn}
            placeholder="Pilih unit"
            options={units.map((unit) => ({
              value: unit.cn,
              label: unit.cn,
              hint: unit.section || unit.kategori,
            }))}
            onChange={(value) => {
              setCn(value);
              setHmTouched(false);
            }}
          />
          <div className="grid min-w-0 gap-3 min-[460px]:grid-cols-2">
            <DatePicker label="Tanggal" value={tanggal} max={data.today} onChange={setTanggal} />
            <div className="min-w-0">
              <Field label="Angka HM unit">
                <Input
                  className={hmProblem ? "border-danger" : undefined}
                  inputMode="numeric"
                  placeholder={cn ? "Belum ada HM, isi bila ada" : "Angka di hour meter"}
                  aria-invalid={hmProblem ? true : undefined}
                  aria-describedby="hm-note"
                  value={hm}
                  onChange={(event) => {
                    setHmTouched(true);
                    setHm(event.target.value.replace(/[^\d]/g, ""));
                  }}
                />
              </Field>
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
                        ? "HM otomatis mengikuti catatan terakhir."
                        : hm === ""
                          ? "HM belum ada. Isi jika tersedia agar jadwal dapat dihitung."
                          : lastHm
                            ? `HM terakhir ${formatHm(lastHm.hm)} (${formatDate(lastHm.tanggal)}).`
                            : "HM unit telah diisi."}
                </span>
              </p>
            </div>
          </div>
          {jenis === "GANTI KOMPONEN" && (
            <div className="space-y-2.5">
              <Field label="Nama mekanik *">
                <Input value={mechanicName} maxLength={120} autoComplete="name" placeholder="Nama mekanik yang mengganti part" required onChange={(event) => setMechanicName(event.target.value)} />
              </Field>
              <p className="text-xs text-muted">Nama mekanik berlaku untuk semua part dalam satu pencatatan.</p>
              {lines.map((line, index) => (
                <div key={index} className="grid min-w-0 gap-3 rounded-xl border border-line bg-soft/40 p-3 min-[460px]:grid-cols-2">
                  <Picker
                    label={`Part ${index + 1}`}
                    value={line.komponen}
                    placeholder="Pilih part"
                    options={components.map((item) => ({ value: item.nama, label: item.nama, hint: `target ${formatHm(item.spoHm)} HM` }))}
                    onChange={(value) => setLines(lines.map((item, i) => (i === index ? { ...item, komponen: value } : item)))}
                  />
                  <Picker
                    label="Kerusakan"
                    value={line.problem}
                    placeholder="Pilih kerusakan"
                    options={data.problems.map((item) => ({ value: item.nama, label: item.nama }))}
                    onChange={(value) => setLines(lines.map((item, i) => (i === index ? { ...item, problem: value } : item)))}
                  />
                  {lines.length > 1 && (
                    <Button variant="dangerText" className="justify-self-start" onClick={() => setLines(lines.filter((_, i) => i !== index))}>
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
            <Button variant="primary" fullOnMobile className="min-h-11" loading={busy} disabled={Boolean(hmProblem) || (jenis === "GANTI KOMPONEN" && !mechanicName.trim())} onClick={() => void submit()}>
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
      <section className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-sm lg:h-full lg:min-h-0">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line px-3.5 py-3 sm:px-4">
          <h2 className="text-sm font-bold">Daftar catatan</h2>
          <span className="text-xs tabular-nums text-muted">{needle ? `${filteredEvents.length.toLocaleString("id-ID")} hasil pencarian` : `${data.events.length.toLocaleString("id-ID")} catatan`}</span>
        </div>
        <div className="shrink-0 border-b border-line px-3.5 py-2.5 sm:px-4">
          <label className="relative block min-w-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <Input className="pl-9" type="search" aria-label="Cari catatan" placeholder="Cari unit, part, atau mekanik" value={find} onChange={(event) => { setFind(event.target.value); setPage(1); }} />
          </label>
        </div>
        <ul className="min-h-0 divide-y divide-line lg:flex-1 lg:overflow-y-auto lg:overscroll-contain">
          {recent.map((event) => (
            <li
              key={event.id}
              className="flex min-w-0 cursor-pointer items-center gap-2.5 px-3.5 py-3 even:bg-soft/45 hover:bg-soft sm:gap-3 sm:px-4"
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
                  {event.jenis === "GANTI KOMPONEN" ? <span className="min-w-0 break-words">Mekanik: {event.mechanicName || "Belum dicatat"}</span> : null}
                </p>
              </div>
              <button
                type="button"
                aria-label={`Ubah catatan ${event.cn} ${formatDate(event.tanggal)}`}
                className={`${buttonClass("secondary")} min-h-9 shrink-0 px-3 text-xs sm:min-h-10 sm:text-sm`}
                onClick={(click) => {
                  click.stopPropagation();
                  setEditing(event);
                }}
              >
                Ubah
              </button>
            </li>
          ))}
          {!recent.length ? (
            <li className="px-4 py-10 text-center text-sm text-muted">Tidak ada catatan yang sesuai pencarian.</li>
          ) : null}
        </ul>
        <div className="flex shrink-0 flex-col gap-2.5 border-t border-line bg-card px-3.5 py-3 sm:px-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs tabular-nums text-muted" aria-live="polite">{start.toLocaleString("id-ID")}–{end.toLocaleString("id-ID")} dari {filteredEvents.length.toLocaleString("id-ID")} catatan</p>
            <label className="flex items-center gap-2 text-xs text-muted">
              <span>Per halaman</span>
              <select aria-label="Catatan per halaman" value={perPage} onChange={(event) => { setPerPage(Number(event.target.value)); setPage(1); }} className="h-9 rounded-lg border border-line bg-card px-2 text-xs text-ink">
                <option value={8}>8</option><option value={12}>12</option><option value={20}>20</option><option value={50}>50</option>
              </select>
            </label>
          </div>
          <nav className="flex min-w-0 items-center justify-between gap-2" aria-label="Pagination daftar catatan">
            <button type="button" aria-label="Halaman sebelumnya" disabled={currentPage === 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className={`${buttonClass("secondary")} min-h-9 min-w-0 flex-1 gap-1 px-2 text-xs disabled:opacity-40 sm:flex-none sm:px-3`}>
              <ChevronLeft className="h-4 w-4" aria-hidden="true" /> Sebelumnya
            </button>
            <span className="shrink-0 text-center text-xs font-semibold tabular-nums text-ink" aria-live="polite">Hal. {currentPage} / {pageCount}</span>
            <button type="button" aria-label="Halaman berikutnya" disabled={currentPage === pageCount} onClick={() => setPage((p) => Math.min(pageCount, p + 1))} className={`${buttonClass("secondary")} min-h-9 min-w-0 flex-1 gap-1 px-2 text-xs disabled:opacity-40 sm:flex-none sm:px-3`}>
              Berikutnya <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </nav>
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
