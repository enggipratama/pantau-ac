import { useEffect, useState } from "react";
import { createFileRoute, getRouteApi, useNavigate, useRouter } from "@tanstack/react-router";
import { btnDanger, btnPrimary, btnSecondary, Field, fieldClass, Modal, Picker } from "@/components/ui";
import { ExcelBar } from "@/components/excel-bar";
import { ViewOnlyNote } from "@/components/admin-only";
import { adminErrorMessage, useIsAdmin } from "@/lib/role";
import { deleteEvent, saveInput, updateEvent } from "@/lib/api";
import { formatDate, formatHm } from "@/lib/format";
import { hmIssues, lastHmBefore } from "@/lib/import-plan";
import type { EventRec } from "@/lib/engine";

const appRoute = getRouteApi("/_app");

export const Route = createFileRoute("/_app/input")({
  validateSearch: (search: Record<string, unknown>): { edit?: number } => {
    const edit = typeof search.edit === "number" ? search.edit : typeof search.edit === "string" ? Number(search.edit) : NaN;
    return Number.isInteger(edit) && edit > 0 ? { edit } : {};
  },
  component: InputPage,
});

type Line = { komponen: string; problem: string };

function InputPage() {
  // Catat is admin-only; the server refuses guests anyway (adminAuth).
  return useIsAdmin() ? <InputForm /> : <GuestInput />;
}

function GuestInput() {
  return (
    <div className="max-w-xl space-y-3">
      <h1 className="text-2xl font-semibold">Catat</h1>
      <p className="text-sm text-pretty text-muted">Mencatat ganti komponen, angka HM, dan impor Excel khusus admin.</p>
      <ViewOnlyNote what="mencatat atau mengimpor data" />
    </div>
  );
}

function InputForm() {
  const data = appRoute.useLoaderData();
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
  const [message, setMessage] = useState<string | null>(null);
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

  const units = data.units.filter((unit) => unit.status === "Aktif");
  const components = data.components.filter((item) => item.status === "Aktif");
  const needle = find.trim().toLowerCase();
  const recent = [...data.events]
    .reverse()
    .filter((event) => !needle || `${event.cn} ${event.komponen ?? ""} ${event.problem ?? ""}`.toLowerCase().includes(needle))
    .slice(0, needle ? 40 : 12);

  async function submit() {
    setBusy(true);
    setMessage(null);
    const result = await saveInput({
      data: {
        jenis,
        cn,
        tanggal,
        hm: hm === "" ? null : Number(hm),
        lines: jenis === "GANTI KOMPONEN" ? lines : [],
      },
    }).catch((err: unknown) => ({ ok: false as const, message: adminErrorMessage(err) }));
    setBusy(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    setHmTouched(false);
    setLines([{ komponen: "", problem: "" }]);
    setMessage("Tersimpan. Daftar pantau sudah ikut berubah.");
    await router.invalidate();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <section className="rounded-xl border border-line bg-card p-4 sm:p-5">
        <h1 className="text-2xl font-semibold">Catat</h1>
        <p className="mt-1 text-sm text-pretty text-muted">Catat ganti komponen atau angka HM. Angka HM boleh dikosongkan dulu, lalu diisi lewat Ubah.</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          {(["GANTI KOMPONEN", "UPDATE HM"] as const).map((item) => (
            <button
              key={item}
              type="button"
              className={`min-h-11 rounded-md border px-3 text-sm ${jenis === item ? "border-steel bg-steel text-steel-ink" : "border-field bg-card"}`}
              onClick={() => setJenis(item)}
            >
              {item === "GANTI KOMPONEN" ? "Ganti komponen" : "Catat angka HM"}
            </button>
          ))}
        </div>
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
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tanggal">
              <input className={fieldClass} type="date" value={tanggal} max={data.today} onChange={(event) => setTanggal(event.target.value)} />
            </Field>
            <div>
              <Field label="Angka HM unit">
                <input
                  className={`${hmProblem ? fieldClass.replace("border-field", "border-danger") : fieldClass} font-mono tabular-nums`}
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
              <p id="hm-note" className={`mt-1.5 text-xs text-pretty ${hmProblem ? "text-danger" : !cn || lastHm ? "text-muted" : "text-amber"}`}>
                {hmProblem
                  ? hmProblem
                  : !cn
                    ? "Terisi otomatis dari HM terakhir setelah unit dipilih."
                    : lastHm
                      ? `HM terakhir ${formatHm(lastHm.hm)} (${formatDate(lastHm.tanggal)}). Naikkan bila hour meter sudah bertambah.`
                      : "Unit ini belum punya angka HM. Isi sekarang supaya jadwal ganti bisa dihitung."}
              </p>
            </div>
          </div>
          {jenis === "GANTI KOMPONEN" && (
            <div className="space-y-3">
              {lines.map((line, index) => (
                <div key={index} className="grid gap-3 rounded-md border border-line p-3 sm:grid-cols-2">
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
                    <button type="button" className={btnDanger} onClick={() => setLines(lines.filter((_, i) => i !== index))}>
                      Hapus baris ini
                    </button>
                  )}
                </div>
              ))}
              <button type="button" className={btnSecondary} onClick={() => setLines([...lines, { komponen: "", problem: "" }])}>
                + Komponen lain, tanggal sama
              </button>
            </div>
          )}
          {message && <p className="text-sm text-ink">{message}</p>}
          <button type="button" disabled={busy || Boolean(hmProblem)} className={`${btnPrimary} min-h-12 w-full sm:w-auto`} onClick={() => void submit()}>
            {busy ? "Menyimpan…" : "Simpan"}
          </button>
          <p className="text-xs text-pretty text-muted">
            Angka HM boleh dikosongkan saat ganti komponen, lalu diisi lewat tombol Ubah. Catatan angka HM tetap wajib ada angkanya.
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
          <input className={fieldClass} type="search" aria-label="Cari catatan" placeholder="Cari unit atau komponen" value={find} onChange={(event) => setFind(event.target.value)} />
        </div>
        <ul className="max-h-[28rem] overflow-y-auto overscroll-contain lg:max-h-[calc(100vh-14rem)]">
          {recent.map((event) => (
            <li key={event.id} className="border-b border-line px-4 py-3 last:border-b-0 even:bg-[#faf7f1]">
              <p className="font-mono text-sm">{event.cn}</p>
              <p className="text-xs text-muted">
                {formatDate(event.tanggal)} · {event.hm == null ? "HM belum diisi" : `HM ${formatHm(event.hm)}`} · {event.jenis === "UPDATE HM" ? "Catatan angka HM" : event.komponen}
              </p>
              <div className="mt-1 flex gap-3">
                <button type="button" className={btnSecondary} onClick={() => setEditing(event)}>
                  Ubah
                </button>
                <button
                  type="button"
                  className={btnDanger}
                  onClick={() => {
                    if (!confirm("Hapus baris ini?")) return;
                    void deleteEvent({ data: { id: event.id } })
                      .then((result) => (result.ok ? router.invalidate() : setMessage(result.message)))
                      .catch((err: unknown) => setMessage(adminErrorMessage(err)));
                  }}
                >
                  Hapus
                </button>
              </div>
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
  const [tanggal, setTanggal] = useState(event.tanggal);
  const [hm, setHm] = useState(event.hm == null ? "" : String(event.hm));
  const [komponen, setKomponen] = useState(event.komponen ?? "");
  const [problem, setProblem] = useState(event.problem ?? "");
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal open title={`Ubah ${event.cn}`} description={event.jenis === "UPDATE HM" ? "Catatan angka HM" : (event.komponen ?? undefined)} onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={(submitEvent) => {
          submitEvent.preventDefault();
          void updateEvent({
            data: {
              id: event.id,
              tanggal,
              hm: hm === "" ? null : Number(hm),
              komponen: event.jenis === "GANTI KOMPONEN" ? komponen : null,
              problem: event.jenis === "GANTI KOMPONEN" ? problem : null,
            },
          }).then(async (result) => {
            if (!result.ok) {
              setError(result.message);
              return;
            }
            await onSaved();
          }, (err: unknown) => setError(adminErrorMessage(err)));
        }}
      >
        <Field label="Tanggal">
          <input className={fieldClass} type="date" max={today} value={tanggal} onChange={(item) => setTanggal(item.target.value)} />
        </Field>
        <Field label="Angka HM unit">
          <input className={`${fieldClass} font-mono`} inputMode="numeric" placeholder="Isi angka HM" value={hm} onChange={(item) => setHm(item.target.value.replace(/[^\d]/g, ""))} />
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
        {error && <p className="text-sm text-danger">{error}</p>}
        <div className="grid grid-cols-2 gap-2">
          <button type="submit" className={btnPrimary}>
            Simpan
          </button>
          <button type="button" className={btnSecondary} onClick={onClose}>
            Batal
          </button>
        </div>
      </form>
    </Modal>
  );
}
