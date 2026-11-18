import { ClipboardPenLine as PageIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { Field, Modal, Picker } from "@/components/ui";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { DatePicker } from "@/components/date-picker";
import { Button, SegmentedControl } from "@/components/button";
import { Alert } from "@/components/alert";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { buttonClass } from "@/lib/button-style";
import { showToast } from "@/lib/toast";
import { ExcelBar } from "@/components/excel-bar";
import { adminErrorMessage, useIsAdmin, useSiteKode, useSnapshot } from "@/lib/role";
import { deleteEvent, saveInput, updateEvent } from "@/lib/api";
import { formatDate, formatHm } from "@/lib/format";
import { hmIssues, lastHmBefore } from "@/lib/import-plan";
import type { EventRec } from "@/lib/engine";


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
        <h1 className="text-2xl font-semibold">Catat</h1>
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
  const [lines, setLines] = useState<Line[]>([{ komponen: "", problem: "" }]);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<EventRec | null>(null);
  const [find, setFind] = useState("");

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
  const recent = [...data.events]
    .reverse()
    .filter((event) => !needle || `${event.cn} ${event.komponen ?? ""} ${event.problem ?? ""}`.toLowerCase().includes(needle))
    .slice(0, needle ? 40 : 12);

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
    showToast("Tersimpan. Daftar pantau sudah ikut berubah.");
    await router.invalidate();
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <section className="min-w-0 rounded-xl border border-line bg-card p-4 sm:p-5">
        <h1 className="text-2xl font-semibold">Catat</h1>
        <p className="mt-1 text-sm text-pretty text-muted">Catat ganti komponen atau angka HM. HM terisi otomatis dari catatan terakhir.</p>
        {failure ? (
          <Alert tone="danger" title={failure.title} className="mt-4">
            {failure.text}
          </Alert>
        ) : null}
        {hmDrop ? (
          <Alert tone="warning" title="HM lebih kecil dari catatan terakhir" className="mt-4" live="status">
            HM {formatHm(Number(hm))} lebih kecil dari terakhir {formatHm(hmDrop.hm)} ({formatDate(hmDrop.tanggal)}). Simpan dikunci sampai angkanya benar.
          </Alert>
        ) : null}
        <SegmentedControl
          label="Jenis catatan"
          className="mt-4"
          value={jenis}
          options={[
            { value: "GANTI KOMPONEN", label: "Ganti komponen" },
            { value: "UPDATE HM", label: "Catat angka HM" },
          ]}
          onChange={setJenis}
        />
        <div className="mt-4 space-y-4">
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
          <div className="grid min-w-0 gap-4 sm:grid-cols-2">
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
              {cn && hm === "" && !hmProblem ? (
                <Alert id="hm-note" tone="warning" compact title="Angka HM kosong" className="mt-1.5">
                  {lastHm ? "Isi angka di hour meter supaya jadwal ganti ikut terhitung." : "Unit ini belum punya angka HM. Isi sekarang supaya jadwal ganti bisa dihitung."}
                </Alert>
              ) : (
                <p id="hm-note" className={`mt-1.5 text-xs text-pretty ${hmProblem ? "font-medium text-danger" : "text-muted"}`}>
                  {hmProblem
                    ? hmProblem
                    : !cn
                      ? "Terisi otomatis dari HM terakhir setelah unit dipilih."
                      : lastHm
                        ? `HM terakhir ${formatHm(lastHm.hm)} (${formatDate(lastHm.tanggal)}). Naikkan bila hour meter sudah bertambah.`
                        : "Angka HM unit ini."}
                </p>
              )}
            </div>
          </div>
          {jenis === "GANTI KOMPONEN" && (
            <div className="space-y-3">
              {lines.map((line, index) => (
                <div key={index} className="grid min-w-0 gap-3 rounded-lg border border-line p-3 sm:grid-cols-2">
                  <Picker
                    label={`Komponen ${index + 1}`}
                    value={line.komponen}
                    placeholder="Pilih komponen"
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
                + Komponen lain, tanggal sama
              </Button>
            </div>
          )}
          <p className="text-sm text-muted">
            Site: <span className="font-semibold text-ink">{data.site.nama}</span>
          </p>
          <Button variant="primary" fullOnMobile className="min-h-12" loading={busy} disabled={Boolean(hmProblem)} onClick={() => void submit()}>
            Simpan
          </Button>
          <p className="text-xs text-pretty text-muted">
            HM terisi otomatis dari catatan terakhir; ubah bila angka di unit berbeda. Catatan angka HM wajib ada angkanya.
          </p>
          <div className="border-t border-line pt-4">
            <h2 className="mb-2 text-sm font-semibold">Excel</h2>
            <ExcelBar parts={data.parts} events={data.events} today={data.today} secondary />
          </div>
        </div>
      </section>
      <section className="flex min-w-0 flex-col self-start overflow-hidden rounded-xl border border-line bg-card lg:sticky lg:top-20">
        <div className="flex items-baseline justify-between gap-3 border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold">Catatan</h2>
          <span className="text-xs text-muted">{needle ? `${recent.length} cocok` : `${recent.length} terbaru dari ${data.events.length}`}</span>
        </div>
        <div className="border-b border-line px-4 py-3">
          <Input type="search" aria-label="Cari catatan" placeholder="Cari unit atau komponen" value={find} onChange={(event) => setFind(event.target.value)} />
        </div>
        <ul className="max-h-[28rem] overflow-y-auto overscroll-contain lg:max-h-[calc(100dvh-14rem)]">
          {recent.map((event) => (
            <li
              key={event.id}
              className="flex cursor-pointer items-center gap-3 border-b border-line px-4 py-2.5 last:border-b-0 even:bg-[#faf7f1] hover:bg-soft"
              onClick={() => setEditing(event)}
            >
              <div className="min-w-0 flex-1">
                <p className="font-mono text-sm">{event.cn}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                  <span className="whitespace-nowrap">{formatDate(event.tanggal)}</span>
                  {event.hm == null ? (
                    <Badge tone="warning">HM belum diisi</Badge>
                  ) : (
                    <span className="whitespace-nowrap tabular-nums">HM {formatHm(event.hm)}</span>
                  )}
                  <span className="min-w-0 truncate">{event.jenis === "UPDATE HM" ? "Catatan angka HM" : event.komponen}</span>
                </p>
              </div>
              <button
                type="button"
                aria-label={`Ubah catatan ${event.cn} ${formatDate(event.tanggal)}`}
                className={`${buttonClass("secondary")} shrink-0`}
                onClick={(click) => {
                  click.stopPropagation();
                  setEditing(event);
                }}
              >
                Ubah
              </button>
            </li>
          ))}
        </ul>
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

function EditEvent({
  event,
  components,
  problems,
  today,
  onClose,
  onSaved,
}: {
  event: EventRec;
  components: string[];
  problems: string[];
  today: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const site = useSiteKode();
  const [tanggal, setTanggal] = useState(event.tanggal);
  const [hm, setHm] = useState(event.hm == null ? "" : String(event.hm));
  const [komponen, setKomponen] = useState(event.komponen ?? "");
  const [problem, setProblem] = useState(event.problem ?? "");
  const [failure, setFailure] = useState<Failure | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  return (
    <Modal open title={`Ubah ${event.cn}`} description={event.jenis === "UPDATE HM" ? "Catatan angka HM" : (event.komponen ?? undefined)} onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={(submitEvent) => {
          submitEvent.preventDefault();
          if (saving) return;
          setSaving(true);
          setFailure(null);
          void updateEvent({
            data: {
              site,
              id: event.id,
              tanggal,
              hm: hm === "" ? null : Number(hm),
              komponen: event.jenis === "GANTI KOMPONEN" ? komponen : null,
              problem: event.jenis === "GANTI KOMPONEN" ? problem : null,
            },
          }).then(
            async (result) => {
              if (!result.ok) {
                setSaving(false);
                setFailure({ title: "Belum bisa disimpan", text: result.message });
                return;
              }
              await onSaved();
              showToast("Perubahan tersimpan.");
            },
            (err: unknown) => {
              setSaving(false);
              setFailure(failureOf(err));
            },
          );
        }}
      >
        {failure ? (
          <Alert tone="danger" title={failure.title}>
            {failure.text}
          </Alert>
        ) : null}
        <DatePicker label="Tanggal" value={tanggal} max={today} onChange={setTanggal} />
        <Field label="Angka HM unit">
          <Input inputMode="numeric" placeholder="Isi angka HM" value={hm} onChange={(item) => setHm(item.target.value.replace(/[^\d]/g, ""))} />
        </Field>
        {event.jenis === "GANTI KOMPONEN" && (
          <>
            <Picker
              label="Komponen"
              value={komponen}
              placeholder="Pilih komponen"
              options={components.map((name) => ({ value: name, label: name }))}
              onChange={setKomponen}
            />
            <Picker
              label="Kerusakan"
              value={problem}
              placeholder="Pilih kerusakan"
              options={problems.map((name) => ({ value: name, label: name }))}
              onChange={setProblem}
            />
          </>
        )}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <Button type="submit" variant="primary" loading={saving}>
            Simpan
          </Button>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Batal
          </Button>
        </div>
      </form>
      <div className="mt-5 border-t border-line pt-2">
        <Button variant="dangerText" className="-ml-2" onClick={() => setConfirming(true)}>
          Hapus catatan ini
        </Button>
      </div>
      <ConfirmDialog
        open={confirming}
        busy={deleting}
        title={`Hapus catatan ${event.cn} tanggal ${formatDate(event.tanggal).replace(/ /g, "\u00a0")}?`}
        description="Catatan yang dihapus tidak bisa dikembalikan."
        onOpenChange={setConfirming}
        onConfirm={() => {
          setDeleting(true);
          setFailure(null);
          deleteEvent({ data: { site, id: event.id } }).then(
            async (result) => {
              setDeleting(false);
              setConfirming(false);
              if (!result.ok) {
                setFailure({ title: "Tidak bisa dihapus", text: result.message });
                return;
              }
              await onSaved();
              showToast(`Catatan ${event.cn} ${formatDate(event.tanggal)} dihapus.`);
            },
            (err: unknown) => {
              setDeleting(false);
              setConfirming(false);
              setFailure(failureOf(err));
            },
          );
        }}
      />
    </Modal>
  );
}
