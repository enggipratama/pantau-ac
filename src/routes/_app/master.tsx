import { Database as PageIcon, Plus, ListFilter } from "lucide-react";
import { useState } from "react";
import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { Field, Modal } from "@/components/ui";
import { Input } from "@/components/ui/input";
import { SelectField } from "@/components/select-field";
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
import { EmptyState } from "@/components/empty-state";
import { useLoadMore } from "@/lib/use-load-more";
import { tableClass, tdClass, tdFirstClass, tdNumClass, thClass, thFirstClass, trClass } from "@/lib/table-style";
import { adminErrorMessage, useIsAdmin, useSiteKode, useSnapshot } from "@/lib/role";
import { kategoriFromEqType, type CategoryRec, type ComponentRec, type ProblemRec, type UnitRec } from "@/lib/engine";

type Tab = "unit" | "komponen" | "problem" | "kategori";

const TAB_META: Record<Tab, { label: string; noun: string }> = {
  unit: { label: "Unit", noun: "unit" },
  komponen: { label: "Komponen", noun: "komponen" },
  problem: { label: "Kerusakan", noun: "kerusakan" },
  kategori: { label: "Kategori", noun: "kategori" },
};


export const Route = createFileRoute("/_app/master")({
  validateSearch: (search: Record<string, unknown>): { catatan?: "belum" } => ({
    catatan: search.catatan === "belum" ? "belum" : undefined,
  }),
  component: MasterPage,
});

function MasterPage() {
  const data = useSnapshot();
  const site = useSiteKode();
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
  // Viewers see the lists read-only; every change is checked per site on the server.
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
    // Match the dashboard: only active units without any input record are "belum dicatat".
    if (search.catatan === "belum" && (item.status !== "Aktif" || noted.has(item.cn))) return false;
    return true;
  });
  const components = data.components.filter((item) => item.nama.toLowerCase().includes(q));
  const problems = data.problems.filter((item) => item.nama.toLowerCase().includes(q));
  const categories = data.categories.filter((item) => item.nama.toLowerCase().includes(q));

  return (
    <div className="space-y-4">
      <div>
        <p className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-steel"><PageIcon className="h-4 w-4" aria-hidden="true" /> Asset registry / Master data</p>
        <h1 className="text-2xl font-semibold">Data master</h1>
        <p className="mt-1 text-sm text-pretty text-muted">Unit, komponen, kerusakan, dan kategori. Ubah angka di sini, jadwal ikut berubah.</p>
      </div>
      <div className="relative z-10 rounded-2xl border border-line bg-card px-3 py-3 shadow-sm sm:px-4">
        <div className="space-y-2 border-b border-line pb-2">
      <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-soft p-1 sm:inline-flex sm:flex-wrap">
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
            className={`min-h-10 min-w-0 rounded-lg px-2 text-[clamp(0.75rem,3vw,0.9rem)] font-medium sm:px-3 ${tab === id ? "bg-steel text-white shadow-sm" : "text-ink hover:bg-card"}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Input
          className="min-w-0 flex-1 basis-full sm:basis-48 sm:max-w-xs"
          type="search"
          aria-label={`Cari ${TAB_META[tab].noun}`}
          placeholder={tab === "unit" ? "Cari CN atau model" : "Cari nama"}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {tab === "unit" ? (
        <button
          type="button"
          className={btnSecondary}
          aria-pressed={search.catatan === "belum"}
          onClick={() => navigate({ search: { catatan: search.catatan === "belum" ? undefined : "belum" }, replace: true })}
        >
          <ListFilter className="h-4 w-4 shrink-0" aria-hidden="true" /> Belum dicatat
        </button>
        ) : null}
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
          <Plus className="h-4 w-4 shrink-0" aria-hidden="true" /> Tambah {TAB_META[tab].noun}
        </button>
        ) : null}
      </div>
        </div>
      </div>
      {notice && !unit && !component && !problem && !category ? (
        <Alert tone="danger" title="Tidak tersimpan">
          {notice}
        </Alert>
      ) : null}

      {tab === "unit" ? (
        units.length === 0 ? (
          <MasterEmpty tab="unit" filtered={Boolean(q) || search.catatan === "belum"} rawEmpty={data.units.length === 0} isAdmin={isAdmin} onAdd={() => { setNotice(null); setUnit("new"); }} />
        ) : (
          <UnitTable units={units} noted={noted} isAdmin={isAdmin} onEdit={setUnit} resetKey={`${q}|${search.catatan ?? ""}`} />
        )
      ) : null}

      {tab === "komponen" ? (
        components.length === 0 ? (
          <MasterEmpty tab="komponen" filtered={Boolean(q)} rawEmpty={data.components.length === 0} isAdmin={isAdmin} onAdd={() => { setNotice(null); setComponent("new"); }} />
        ) : (
        <TableFrame label="Daftar komponen" total={components.length} shown={components.length} noun="komponen" maxHeight="">
          <ul className="divide-y divide-line">
            {components.map((item) => (
              <li key={item.id} className="flex min-w-0 items-center gap-3 px-3 py-3 even:bg-soft/30 sm:px-4">
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-semibold text-ink">{item.nama}</p>
                  <p className="mt-0.5 text-xs text-muted">Target {formatHm(item.spoHm)} HM · {item.status}</p>
                  {item.brand ? <p className="mt-0.5 break-words text-xs text-muted">Merek: {item.brand}</p> : null}
                </div>
                {isAdmin ? <button type="button" className="inline-flex min-h-10 shrink-0 items-center rounded-lg border border-line px-3 text-xs font-semibold text-steel hover:bg-soft" onClick={() => setComponent(item)}>Ubah</button> : null}
              </li>
            ))}
          </ul>
        </TableFrame>
        )
      ) : null}

      {tab === "problem" ? (
        problems.length === 0 ? (
          <MasterEmpty tab="problem" filtered={Boolean(q)} rawEmpty={data.problems.length === 0} isAdmin={isAdmin} onAdd={() => { setNotice(null); setProblem("new"); }} />
        ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-card">
          {problems.map((item) => (
            <li key={item.id}>
              <button type="button" className="min-h-12 w-full px-4 text-left text-sm" disabled={!isAdmin} onClick={() => setProblem(item)}>
                {item.nama}
              </button>
            </li>
          ))}
        </ul>
        )
      ) : null}

      {tab === "kategori" ? (
        categories.length === 0 ? (
          <MasterEmpty tab="kategori" filtered={Boolean(q)} rawEmpty={data.categories.length === 0} isAdmin={isAdmin} onAdd={() => { setNotice(null); setCategory("new"); }} />
        ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-card">
          {categories.map((item) => (
            <li key={item.id}>
              <button type="button" className="flex min-h-14 w-full items-center justify-between px-4 text-left" disabled={!isAdmin} onClick={() => setCategory(item)}>
                <span className="text-sm">{item.nama}</span>
                <span className="text-sm tabular-nums">{item.avgHmHari} HM/hari</span>
              </button>
            </li>
          ))}
        </ul>
        )
      ) : null}

      {unit && (
        <UnitModal
          key={unit === "new" ? "new-unit" : unit.cn}
          draft={unit}
          categories={data.categories}
          measured={data.measured}
          error={notice}
          busy={busy}
          onClose={() => { setUnit(null); setNotice(null); }}
          onSave={(input) => run(saveUnit({ data: { ...input, site } }))}
          onDelete={(cn) => run(deleteUnit({ data: { site, cn } }), "Dihapus.")}
        />
      )}
      {component && (
        <ComponentModal
          key={component === "new" ? "new-comp" : component.id}
          draft={component}
          error={notice}
          busy={busy}
          onClose={() => { setComponent(null); setNotice(null); }}
          onSave={(input) => run(saveComponent({ data: { ...input, site } }))}
          onDelete={(id) => run(deleteComponent({ data: { site, id } }), "Dihapus.")}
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
          onSave={(input) => run(saveProblem({ data: { ...input, site } }))}
          onDelete={(id) => run(deleteProblem({ data: { site, id } }), "Dihapus.")}
        />
      )}
      {category && (
        <CategoryModal
          key={category === "new" ? "new-cat" : category.id}
          draft={category}
          error={notice}
          busy={busy}
          onClose={() => { setCategory(null); setNotice(null); }}
          onSave={(input) => run(saveCategory({ data: { ...input, site } }))}
          onDelete={(id) => run(deleteCategory({ data: { site, id } }), "Dihapus.")}
        />
      )}
    </div>
  );
}


function MasterEmpty({
  tab,
  filtered,
  rawEmpty,
  isAdmin,
  onAdd,
}: {
  tab: Tab;
  filtered: boolean;
  rawEmpty: boolean;
  isAdmin: boolean;
  onAdd: () => void;
}) {
  const { noun } = TAB_META[tab];
  const message = rawEmpty && !filtered ? `Belum ada ${noun} di site ini` : `Tidak ada ${noun} yang cocok.`;
  const showAdd = isAdmin && rawEmpty && !filtered;
  return <EmptyState message={message} action={showAdd ? { label: `Tambah ${noun}`, onClick: onAdd } : undefined} />;
}

function UnitTable({
  units, noted, isAdmin, onEdit, resetKey,
}: {
  units: UnitRec[];
  noted: Set<string>;
  isAdmin: boolean;
  onEdit: (unit: UnitRec) => void;
  resetKey: string;
}) {
  const page = useLoadMore(units, 60, resetKey);
  const catatan = (item: UnitRec) => noted.has(item.cn) ? item.status : "Belum dicatat";
  return (
    <TableFrame label="Daftar unit" total={page.total} shown={page.shown} noun="unit" onMore={page.more} step={page.step} maxHeight="">
      <ul className="divide-y divide-line">
        {page.visible.map((item) => (
          <li key={item.cn} className="min-w-0 px-3 py-3 even:bg-soft/30 sm:px-4">
            <div className="flex min-w-0 items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono text-sm font-semibold text-ink">{item.cn}</p>
                <p className="mt-1 break-words text-xs text-muted">{[item.model, item.kategori, item.section || item.site].filter(Boolean).join(" · ") || "Data belum lengkap"}</p>
                <p className="mt-1 text-xs text-muted">{catatan(item)}</p>
              </div>
              {isAdmin ? <button type="button" className="inline-flex min-h-10 shrink-0 items-center rounded-lg border border-line px-3 text-xs font-semibold text-steel hover:bg-soft" onClick={() => onEdit(item)}>Ubah</button> : null}
            </div>
            <details className="group mt-2 rounded-lg border border-line bg-card">
              <summary className="flex min-h-9 cursor-pointer items-center justify-between gap-2 px-3 text-xs font-semibold text-steel">Detail unit <span className="text-muted group-open:rotate-180">⌄</span></summary>
              <dl className="grid grid-cols-2 gap-3 border-t border-line p-3 text-xs sm:grid-cols-3">
                {([
                  ["Model", item.model || "-"],
                  ["Tipe alat", item.eqType || "-"],
                  ["Kategori", item.kategori || "-"],
                  ["Lokasi", item.site || "-"],
                  ["Section", item.section || "-"],
                  ["HM/hari khusus", item.avgOverride == null ? "-" : formatAvg(item.avgOverride)],
                  ["Status", item.status],
                  ["Catatan", catatan(item)],
                ] as [string, string][]).map(([label, value]) => (
                  <div key={label} className="min-w-0">
                    <dt className="text-muted">{label}</dt>
                    <dd className="mt-0.5 break-words font-medium text-ink">{value}</dd>
                  </div>
                ))}
              </dl>
            </details>
          </li>
        ))}
        {!units.length ? <li className="px-4 py-6 text-sm text-muted">Tidak ada unit yang cocok.</li> : null}
      </ul>
    </TableFrame>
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
            section,
            status,
            avgOverride: avg.trim() === "" ? null : Number(avg),
          });
        }}
      >
        <Field label="CN unit">
          <Input value={cn} onChange={(event) => setCn(event.target.value)} />
        </Field>
        <Field label="Model">
          <Input value={model} onChange={(event) => setModel(event.target.value)} />
        </Field>
        <Field label="Tipe alat">
          <Input
            value={eqType}
            onChange={(event) => {
              const next = event.target.value;
              setEqType(next);
              if (!kategoriManual) setKategori(kategoriFromEqType(next, categories));
            }}
          />
        </Field>
        <SelectField
          label="Kategori"
          value={kategori}
          onChange={(next) => {
            setKategori(next);
            setKategoriManual(true);
          }}
          options={[
            { value: "", label: "Belum diisi" },
            ...(kategori && !categories.some((item) => item.nama === kategori) ? [{ value: kategori, label: `${kategori} · belum ada di daftar` }] : []),
            ...categories.map((item) => ({ value: item.nama, label: `${item.nama} · ${item.avgHmHari} HM/hari` })),
          ]}
        />
        <KategoriHint eqType={eqType} kategori={kategori} manual={kategoriManual} categories={categories} onUse={(nama) => {
          setKategori(nama);
          setKategoriManual(false);
        }} />
        <Field label="Section">
          <Input value={section} onChange={(event) => setSection(event.target.value)} />
        </Field>
        <SelectField
          label="Status"
          value={status}
          onChange={setStatus}
          options={[
            { value: "Aktif", label: "Aktif" },
            { value: "Nonaktif", label: "Nonaktif" },
          ]}
        />
        <Field label="HM per hari khusus unit ini">
          <Input inputMode="decimal" placeholder="Kosongkan kalau ikut rata-rata kategori" value={avg} onChange={(event) => setAvg(event.target.value)} />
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
          <Input value={nama} onChange={(event) => setNama(event.target.value)} />
        </Field>
        <Field label="Target HM">
          <Input inputMode="numeric" value={spo} onChange={(event) => setSpo(event.target.value.replace(/[^\d]/g, ""))} />
        </Field>
        <Field label="Merek">
          <Input value={brand} onChange={(event) => setBrand(event.target.value)} />
        </Field>
        <SelectField
          label="Status"
          value={status}
          onChange={setStatus}
          options={[
            { value: "Aktif", label: "Aktif" },
            { value: "Nonaktif", label: "Nonaktif" },
          ]}
        />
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
          <Input value={nama} onChange={(event) => setNama(event.target.value)} />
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
          <Input value={nama} onChange={(event) => setNama(event.target.value)} />
        </Field>
        <Field label="Rata-rata HM/hari">
          <Input inputMode="decimal" value={avg} onChange={(event) => setAvg(event.target.value)} />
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
