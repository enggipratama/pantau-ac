import { useState } from "react";
import { createFileRoute, getRouteApi, useNavigate, useRouter } from "@tanstack/react-router";
import { Field, fieldClass, Modal } from "@/components/ui";
import { btnPrimary, btnSecondary } from "@/lib/button-style";
import { Alert } from "@/components/alert";
import { DeleteButton } from "@/components/confirm-dialog";
import { Button } from "@/components/button";
import { showToast } from "@/lib/toast";
import {
  deleteCategory,
  deleteComponent,
  deleteProblem,
  deleteUnit,
  saveCategory,
  saveComponent,
  saveProblem,
  saveUnit,
} from "@/lib/api";
import { formatAvg, formatHm } from "@/lib/format";
import { TableFrame } from "@/components/data-table";
import { useLoadMore } from "@/lib/use-load-more";
import { tableClass, tdClass, tdFirstClass, tdNumClass, thClass, thFirstClass, trClass } from "@/lib/table-style";
import { adminErrorMessage, useIsAdmin } from "@/lib/role";
import { kategoriFromEqType, type CategoryRec, type ComponentRec, type ProblemRec, type UnitRec } from "@/lib/engine";

const appRoute = getRouteApi("/_app");
type Tab = "unit" | "komponen" | "problem" | "kategori";

export const Route = createFileRoute("/_app/master")({
  validateSearch: (search: Record<string, unknown>): { catatan?: "belum" } => ({
    catatan: search.catatan === "belum" ? "belum" : undefined,
  }),
  component: MasterPage,
});

function MasterPage() {
  const data = appRoute.useLoaderData();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/master" });
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("unit");
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [unit, setUnit] = useState<UnitRec | "new" | null>(null);
  const [component, setComponent] = useState<ComponentRec | "new" | null>(null);
  const [problem, setProblem] = useState<ProblemRec | "new" | null>(null);
  const [category, setCategory] = useState<CategoryRec | "new" | null>(null);
  // Guests see the lists read-only; every change is admin-only on the server.
  const isAdmin = useIsAdmin();
  const [busy, setBusy] = useState(false);
  const run = (call: Promise<{ ok: boolean; message?: string }>, okText = "Tersimpan.") => {
    setBusy(true);
    void call.then(
      (result) => done(result, okText),
      (err: unknown) => done({ ok: false, message: adminErrorMessage(err) }, okText),
    ).finally(() => setBusy(false));
  };

  async function done(result: { ok: boolean; message?: string }, okText: string) {
    if (!result.ok) {
      setNotice(result.message ?? "Gagal tersimpan, coba lagi.");
      return;
    }
    showToast(okText);
    setNotice(null);
    setUnit(null);
    setComponent(null);
    setProblem(null);
    setCategory(null);
    await router.invalidate();
  }

  const q = query.trim().toLowerCase();
  const noted = new Set(data.events.map((event) => event.cn));
  const units = data.units.filter((item) => {
    const matches = `${item.cn} ${item.model} ${item.eqType} ${item.kategori} ${item.site} ${item.section}`.toLowerCase().includes(q);
    if (!matches) return false;
    if (search.catatan === "belum" && noted.has(item.cn)) return false;
    return true;
  });
  const components = data.components.filter((item) => item.nama.toLowerCase().includes(q));
  const problems = data.problems.filter((item) => item.nama.toLowerCase().includes(q));
  const categories = data.categories.filter((item) => item.nama.toLowerCase().includes(q));

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Data master</h1>
        <p className="mt-1 text-sm text-pretty text-muted">Unit, komponen, kerusakan, dan kategori. Ubah angka di sini, jadwal ikut berubah.</p>
      </div>
      <div className="sticky top-14 z-30 -mx-3 space-y-2 border-b border-line bg-bg/95 px-3 py-2 backdrop-blur sm:-mx-4 sm:px-4">
      <div className="grid grid-cols-4 gap-1 sm:flex sm:gap-2">
        {(
          [
            ["unit", "Unit"],
            ["komponen", "Komponen"],
            ["problem", "Kerusakan"],
            ["kategori", "Kategori"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            className={`min-h-11 shrink-0 rounded-md px-2 text-sm sm:px-3 ${tab === id ? "bg-steel text-steel-ink" : "border border-field bg-card"}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <input
          className={`${fieldClass} min-w-0 flex-1 basis-48 sm:max-w-xs`}
          type="search"
          aria-label={`Cari ${tab === "problem" ? "kerusakan" : tab}`}
          placeholder={tab === "unit" ? "Cari CN, model, kategori, section" : "Cari nama"}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <button
          type="button"
          className={btnSecondary}
          aria-pressed={search.catatan === "belum"}
          onClick={() => navigate({ search: { catatan: search.catatan === "belum" ? undefined : "belum" }, replace: true })}
        >
          Belum dicatat
        </button>
        {isAdmin ? (
        <button
          type="button"
          className={btnPrimary}
          onClick={() => {
            setNotice(null);
            if (tab === "unit") setUnit("new");
            if (tab === "komponen") setComponent("new");
            if (tab === "problem") setProblem("new");
            if (tab === "kategori") setCategory("new");
          }}
        >
          Tambah {tab}
        </button>
        ) : null}
      </div>
      </div>
      {notice && !unit && !component && !problem && !category ? (
        <Alert tone="danger" title="Tidak tersimpan">
          {notice}
        </Alert>
      ) : null}

      {tab === "unit" && <UnitTable units={units} noted={noted} isAdmin={isAdmin} onEdit={setUnit} resetKey={`${q}|${search.catatan ?? ""}`} />}

      {tab === "komponen" && (
        <TableFrame label="Daftar komponen" total={components.length} shown={components.length} noun="komponen">
          <table className={`${tableClass} min-w-[32rem]`}>
            <thead>
              <tr>
                <th scope="col" className={thFirstClass}>Komponen</th>
                <th scope="col" className={thClass}>Merek</th>
                <th scope="col" className={thClass}>Status</th>
                <th scope="col" className={`${thClass} text-right`}>Target HM</th>
                {isAdmin ? <th scope="col" className={thClass}><span className="sr-only">Ubah</span></th> : null}
              </tr>
            </thead>
            <tbody>
              {components.map((item) => (
                <tr key={item.id} className={trClass}>
                  <th scope="row" className={`${tdFirstClass} text-left font-medium`}>{item.nama}</th>
                  <td className={tdClass}>{item.brand || <span className="text-muted">Belum diisi</span>}</td>
                  <td className={tdClass}>{item.status}</td>
                  <td className={tdNumClass}>{formatHm(item.spoHm)}</td>
                  {isAdmin ? (
                    <td className={`${tdClass} py-0 text-right`}>
                      <button type="button" className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-steel" onClick={() => setComponent(item)}>
                        Ubah
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </TableFrame>
      )}

      {tab === "problem" && (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-card">
          {problems.map((item) => (
            <li key={item.id}>
              <button type="button" className="min-h-12 w-full px-4 text-left text-sm" disabled={!isAdmin} onClick={() => setProblem(item)}>
                {item.nama}
              </button>
            </li>
          ))}
        </ul>
      )}

      {tab === "kategori" && (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-card">
          {categories.map((item) => (
            <li key={item.id}>
              <button type="button" className="flex min-h-14 w-full items-center justify-between px-4 text-left" disabled={!isAdmin} onClick={() => setCategory(item)}>
                <span className="text-sm">{item.nama}</span>
                <span className="font-mono text-sm tabular-nums">{item.avgHmHari} HM/hari</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {unit && (
        <UnitModal
          key={unit === "new" ? "new-unit" : unit.cn}
          draft={unit}
          categories={data.categories}
          measured={data.measured}
          error={notice}
          busy={busy}
          onClose={() => { setUnit(null); setNotice(null); }}
          onSave={(input) => run(saveUnit({ data: input }))}
          onDelete={(cn) => run(deleteUnit({ data: { cn } }), "Dihapus.")}
        />
      )}
      {component && (
        <ComponentModal
          key={component === "new" ? "new-comp" : component.id}
          draft={component}
          error={notice}
          busy={busy}
          onClose={() => { setComponent(null); setNotice(null); }}
          onSave={(input) => run(saveComponent({ data: input }))}
          onDelete={(id) => run(deleteComponent({ data: { id } }), "Dihapus.")}
        />
      )}
      {problem && (
        <NameModal
          key={problem === "new" ? "new-problem" : problem.id}
          title="Kerusakan"
          draft={problem}
          error={notice}
          busy={busy}
          onClose={() => { setProblem(null); setNotice(null); }}
          onSave={(input) => run(saveProblem({ data: input }))}
          onDelete={(id) => run(deleteProblem({ data: { id } }), "Dihapus.")}
        />
      )}
      {category && (
        <CategoryModal
          key={category === "new" ? "new-cat" : category.id}
          draft={category}
          error={notice}
          busy={busy}
          onClose={() => { setCategory(null); setNotice(null); }}
          onSave={(input) => run(saveCategory({ data: input }))}
          onDelete={(id) => run(deleteCategory({ data: { id } }), "Dihapus.")}
        />
      )}
    </div>
  );
}

function UnitTable({
  units,
  noted,
  isAdmin,
  onEdit,
  resetKey,
}: {
  units: UnitRec[];
  noted: Set<string>;
  isAdmin: boolean;
  onEdit: (unit: UnitRec) => void;
  resetKey: string;
}) {
  const page = useLoadMore(units, 60, resetKey);
  const catatan = (item: UnitRec) => (noted.has(item.cn) ? item.status : "Belum dicatat");
  return (
    <>
      <div className="md:hidden">
        <TableFrame label="Daftar unit" total={page.total} shown={page.shown} noun="unit" onMore={page.more} step={page.step} maxHeight="">
          <ul>
            {page.visible.map((item) => (
              <li key={item.cn} className="border-b border-line last:border-b-0 even:bg-[#faf7f1]">
                <button
                  type="button"
                  className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-2 text-left disabled:cursor-default"
                  disabled={!isAdmin}
                  onClick={() => onEdit(item)}
                >
                  <span className="min-w-0">
                    <span className="block font-mono text-sm">{item.cn}</span>
                    <span className="block truncate text-xs text-muted">
                      {[item.model, item.kategori, item.section || item.site].filter(Boolean).join(" · ") || "Data belum lengkap"}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs text-muted">{catatan(item)}</span>
                </button>
              </li>
            ))}
            {units.length === 0 ? <li className="px-4 py-6 text-sm text-muted">Tidak ada unit yang cocok.</li> : null}
          </ul>
        </TableFrame>
      </div>
      <div className="hidden md:block">
        <TableFrame label="Tabel unit" total={page.total} shown={page.shown} noun="unit" onMore={page.more} step={page.step}>
          <table className={`${tableClass} min-w-[60rem] [&_td]:whitespace-nowrap`}>
            <thead>
              <tr>
                <th scope="col" className={thFirstClass}>CN unit</th>
                <th scope="col" className={thClass}>Model</th>
                <th scope="col" className={thClass}>Tipe alat</th>
                <th scope="col" className={thClass}>Kategori</th>
                <th scope="col" className={thClass}>Lokasi</th>
                <th scope="col" className={thClass}>Section</th>
                <th scope="col" className={`${thClass} text-right`}>HM/hari khusus</th>
                <th scope="col" className={thClass}>Catatan</th>
                {isAdmin ? <th scope="col" className={thClass}><span className="sr-only">Ubah</span></th> : null}
              </tr>
            </thead>
            <tbody>
              {page.visible.map((item) => (
                <tr key={item.cn} className={trClass}>
                  <th scope="row" className={`${tdFirstClass} text-left font-mono font-normal`}>{item.cn}</th>
                  <td className={tdClass}>{item.model || "-"}</td>
                  <td className={tdClass}>{item.eqType || "-"}</td>
                  <td className={tdClass}>{item.kategori || <span className="text-muted">Belum ada</span>}</td>
                  <td className={tdClass}>{item.site || "-"}</td>
                  <td className={tdClass}>{item.section || "-"}</td>
                  <td className={tdNumClass}>{item.avgOverride == null ? "-" : formatAvg(item.avgOverride)}</td>
                  <td className={`${tdClass} whitespace-nowrap ${noted.has(item.cn) ? "" : "text-muted"}`}>{catatan(item)}</td>
                  {isAdmin ? (
                    <td className={`${tdClass} py-0 text-right`}>
                      <button type="button" className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-steel" onClick={() => onEdit(item)}>
                        Ubah
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))}
              {units.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-3 py-6 text-sm text-muted">Tidak ada unit yang cocok.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </TableFrame>
      </div>
    </>
  );
}

function UnitModal({
  draft,
  categories,
  measured,
  onClose,
  onSave,
  onDelete,
  error,
  busy,
}: {
  draft: UnitRec | "new" | null;
  categories: CategoryRec[];
  measured: { cn: string; avg: number | null }[];
  onClose: () => void;
  onSave: (input: {
    originalCn: string;
    cn: string;
    model: string;
    eqType: string;
    kategori: string;
    site: string;
    section: string;
    status: string;
    avgOverride: number | null;
  }) => void;
  onDelete: (cn: string) => void;
  error?: string | null;
  busy?: boolean;
}) {
  const source = draft && draft !== "new" ? draft : null;
  const [cn, setCn] = useState(source?.cn ?? "");
  const [model, setModel] = useState(source?.model ?? "");
  const [eqType, setEqType] = useState(source?.eqType ?? "");
  const [kategori, setKategori] = useState(source?.kategori ?? "");
  // Excel MASTER_UNIT!D: category follows the equipment type until picked by hand.
  const [kategoriManual, setKategoriManual] = useState(Boolean(source?.kategori) && source?.kategori !== kategoriFromEqType(source?.eqType ?? "", categories));
  const [site, setSite] = useState(source?.site ?? "");
  const [section, setSection] = useState(source?.section ?? "");
  const [status, setStatus] = useState(source?.status ?? "Aktif");
  const [avg, setAvg] = useState(source?.avgOverride == null ? "" : String(source.avgOverride));
  const measuredAvg = source ? measured.find((item) => item.cn === source.cn)?.avg : null;
  return (
    <Modal key={source?.cn ?? "new-unit"} open={draft != null} title={source ? "Ubah unit" : "Unit baru"} onClose={onClose}>
      {error ? <Alert tone="danger" title="Tidak tersimpan" className="mb-3">{error}</Alert> : null}
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          onSave({
            originalCn: source?.cn ?? "",
            cn,
            model,
            eqType,
            kategori,
            site,
            section,
            status,
            avgOverride: avg.trim() === "" ? null : Number(avg),
          });
        }}
      >
        <Field label="CN unit">
          <input className={`${fieldClass} font-mono`} value={cn} onChange={(event) => setCn(event.target.value)} />
        </Field>
        <Field label="Model">
          <input className={fieldClass} value={model} onChange={(event) => setModel(event.target.value)} />
        </Field>
        <Field label="Tipe alat">
          <input
            className={fieldClass}
            value={eqType}
            onChange={(event) => {
              const next = event.target.value;
              setEqType(next);
              if (!kategoriManual) setKategori(kategoriFromEqType(next, categories));
            }}
          />
        </Field>
        <Field label="Kategori">
          <select
            className={fieldClass}
            value={kategori}
            onChange={(event) => {
              setKategori(event.target.value);
              setKategoriManual(true);
            }}
          >
            <option value="">Belum diisi</option>
            {kategori && !categories.some((item) => item.nama === kategori) ? <option value={kategori}>{kategori} · belum ada di daftar</option> : null}
            {categories.map((item) => (
              <option key={item.id} value={item.nama}>
                {item.nama} · {item.avgHmHari} HM/hari
              </option>
            ))}
          </select>
        </Field>
        <KategoriHint eqType={eqType} kategori={kategori} manual={kategoriManual} categories={categories} onUse={(nama) => {
          setKategori(nama);
          setKategoriManual(false);
        }} />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Lokasi">
            <input className={fieldClass} value={site} onChange={(event) => setSite(event.target.value)} />
          </Field>
          <Field label="Section">
            <input className={fieldClass} value={section} onChange={(event) => setSection(event.target.value)} />
          </Field>
        </div>
        <Field label="Status">
          <select className={fieldClass} value={status} onChange={(event) => setStatus(event.target.value)}>
            <option>Aktif</option>
            <option>Nonaktif</option>
          </select>
        </Field>
        <Field label="HM per hari khusus unit ini">
          <input className={fieldClass} inputMode="decimal" placeholder="Kosongkan kalau ikut rata-rata kategori" value={avg} onChange={(event) => setAvg(event.target.value)} />
        </Field>
        {measuredAvg != null && (
          <p className="text-xs text-muted">
            Dari catatan HM unit ini: {measuredAvg.toFixed(1)} jam per hari. Angka itu bisa diisi ke kolom di atas.
          </p>
        )}
        <div className="flex flex-wrap gap-2 pt-2">
          <Button type="submit" variant="primary" fullOnMobile loading={busy}>
            Simpan
          </Button>
          {source && (
            <DeleteButton title={`Hapus unit ${source.cn}?`} description="Hanya bisa jika unit belum punya catatan." onConfirm={() => onDelete(source.cn)} />
          )}
        </div>
      </form>
    </Modal>
  );
}

function ComponentModal({
  draft,
  onClose,
  onSave,
  onDelete,
  error,
  busy,
}: {
  draft: ComponentRec | "new" | null;
  onClose: () => void;
  onSave: (input: { id: number | null; nama: string; spoHm: number; brand: string; status: string }) => void;
  onDelete: (id: number) => void;
  error?: string | null;
  busy?: boolean;
}) {
  const source = draft && draft !== "new" ? draft : null;
  const [nama, setNama] = useState(source?.nama ?? "");
  const [spo, setSpo] = useState(source ? String(source.spoHm) : "");
  const [brand, setBrand] = useState(source?.brand ?? "");
  const [status, setStatus] = useState(source?.status ?? "Aktif");
  return (
    <Modal key={source?.id ?? "new-comp"} open={draft != null} title={source ? "Ubah komponen" : "Komponen baru"} onClose={onClose}>
      {error ? <Alert tone="danger" title="Tidak tersimpan" className="mb-3">{error}</Alert> : null}
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          onSave({ id: source?.id ?? null, nama, spoHm: Number(spo), brand, status });
        }}
      >
        <Field label="Nama">
          <input className={fieldClass} value={nama} onChange={(event) => setNama(event.target.value)} />
        </Field>
        <Field label="Target HM">
          <input className={`${fieldClass} font-mono`} inputMode="numeric" value={spo} onChange={(event) => setSpo(event.target.value.replace(/[^\d]/g, ""))} />
        </Field>
        <Field label="Merek">
          <input className={fieldClass} value={brand} onChange={(event) => setBrand(event.target.value)} />
        </Field>
        <Field label="Status">
          <select className={fieldClass} value={status} onChange={(event) => setStatus(event.target.value)}>
            <option>Aktif</option>
            <option>Nonaktif</option>
          </select>
        </Field>
        <p className="text-xs text-pretty text-muted">Target HM adalah angka jam yang diharapkan sampai komponen ini diganti. Mengubah nama ikut mengubah catatan lama.</p>
        <div className="flex gap-2">
          <Button type="submit" variant="primary" fullOnMobile loading={busy}>
            Simpan
          </Button>
          {source && (
            <DeleteButton title={`Hapus komponen ${source.nama}?`} description="Hanya bisa jika komponen belum pernah dicatat." onConfirm={() => onDelete(source.id)} />
          )}
        </div>
      </form>
    </Modal>
  );
}

function NameModal({
  title,
  draft,
  onClose,
  onSave,
  onDelete,
  error,
  busy,
}: {
  title: string;
  draft: ProblemRec | "new" | null;
  onClose: () => void;
  onSave: (input: { id: number | null; nama: string }) => void;
  onDelete: (id: number) => void;
  error?: string | null;
  busy?: boolean;
}) {
  const source = draft && draft !== "new" ? draft : null;
  const [nama, setNama] = useState(source?.nama ?? "");
  return (
    <Modal key={source?.id ?? "new-problem"} open={draft != null} title={source ? `Ubah ${title.toLowerCase()}` : `${title} baru`} onClose={onClose}>
      {error ? <Alert tone="danger" title="Tidak tersimpan" className="mb-3">{error}</Alert> : null}
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          onSave({ id: source?.id ?? null, nama });
        }}
      >
        <Field label="Nama">
          <input className={fieldClass} value={nama} onChange={(event) => setNama(event.target.value)} />
        </Field>
        <div className="flex gap-2">
          <Button type="submit" variant="primary" fullOnMobile loading={busy}>
            Simpan
          </Button>
          {source && (
            <DeleteButton title={`Hapus kerusakan ${source.nama}?`} description="Hanya bisa jika kerusakan ini tidak dipakai catatan." onConfirm={() => onDelete(source.id)} />
          )}
        </div>
      </form>
    </Modal>
  );
}

function CategoryModal({
  draft,
  onClose,
  onSave,
  onDelete,
  error,
  busy,
}: {
  draft: CategoryRec | "new" | null;
  onClose: () => void;
  onSave: (input: { id: number | null; nama: string; avgHmHari: number }) => void;
  onDelete: (id: number) => void;
  error?: string | null;
  busy?: boolean;
}) {
  const source = draft && draft !== "new" ? draft : null;
  const [nama, setNama] = useState(source?.nama ?? "");
  const [avg, setAvg] = useState(source ? String(source.avgHmHari) : "");
  return (
    <Modal key={source?.id ?? "new-cat"} open={draft != null} title={source ? "Ubah kategori" : "Kategori baru"} onClose={onClose}>
      {error ? <Alert tone="danger" title="Tidak tersimpan" className="mb-3">{error}</Alert> : null}
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          onSave({ id: source?.id ?? null, nama, avgHmHari: Number(avg) });
        }}
      >
        <Field label="Nama kategori">
          <input className={fieldClass} value={nama} onChange={(event) => setNama(event.target.value)} />
        </Field>
        <Field label="Rata-rata HM/hari">
          <input className={`${fieldClass} font-mono`} inputMode="decimal" value={avg} onChange={(event) => setAvg(event.target.value)} />
        </Field>
        <p className="text-xs text-pretty text-muted">Dipakai untuk menghitung jadwal ganti bila unit tidak punya angka HM per hari sendiri.</p>
        <div className="flex gap-2">
          <Button type="submit" variant="primary" fullOnMobile loading={busy}>
            Simpan
          </Button>
          {source && (
            <DeleteButton title={`Hapus kategori ${source.nama}?`} description="Hanya bisa jika kategori tidak dipakai unit." onConfirm={() => onDelete(source.id)} />
          )}
        </div>
      </form>
    </Modal>
  );
}

function KategoriHint({
  eqType,
  kategori,
  manual,
  categories,
  onUse,
}: {
  eqType: string;
  kategori: string;
  manual: boolean;
  categories: CategoryRec[];
  onUse: (nama: string) => void;
}) {
  const saran = kategoriFromEqType(eqType, categories);
  if (!eqType.trim()) return <p className="-mt-1 text-xs text-muted">Kategori terisi otomatis dari tipe alat, seperti di Excel.</p>;
  if (!saran) return <p className="-mt-1 text-xs text-muted">Tipe alat ini tidak cocok dengan kategori mana pun. Pilih sendiri bila perlu.</p>;
  if (saran === kategori) return <p className="-mt-1 text-xs text-muted">Otomatis dari tipe alat: {saran}.</p>;
  return (
    <p className="-mt-1 text-xs text-muted">
      Saran dari tipe alat: {saran}.{" "}
      {manual ? (
        <button type="button" className="text-steel underline underline-offset-4" onClick={() => onUse(saran)}>
          Pakai saran
        </button>
      ) : null}
    </p>
  );
}
