import { PageControls } from "@/components/ui/page-controls";
import { RowAction } from "@/components/row-action";
import { DialogFooter } from "@/components/ui/dialog";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BentoGrid } from "@/components/ui/bento-grid";
import { KpiCard } from "@/components/ui/kpi-card";
import { Database as PageIcon, Plus, ListFilter, Search, Layers3, Wrench, AlertTriangle, Tags, RotateCcw, Download, FileDown, Upload } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { Field, Modal, Toolbar, ChipRow, CardActions, FormGrid, ListRow } from "@/components/ui";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { SelectField } from "@/components/select-field";
import { btnPrimary, btnSecondary } from "@/lib/button-style";
import { Alert } from "@/components/alert";
import { DeleteButton } from "@/components/confirm-dialog";
import { ImportReviewDialog } from "@/components/import-review-dialog";
import { Button } from "@/components/button";
import { showToast } from "@/lib/toast";
import { downloadMasterTemplate, downloadMasterWorkbook, parseMasterWorkbook, type MasterUpload } from "@/lib/master-excel";
import { importMasters, previewMasters } from "@/lib/master-import-api";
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
import { EmptyState } from "@/components/empty-state";
import { adminErrorMessage, useIsAdmin, useSiteKode, useSnapshot } from "@/lib/role";
import { kategoriFromEqType, type CategoryRec, type ComponentRec, type ProblemRec, type UnitRec } from "@/lib/engine";

type Tab = "unit" | "komponen" | "problem" | "kategori";

/** KPI captions: 2-3 words so every card stays one line tall. */
const KPI_HINT: Record<Tab, string> = { unit: "Unit terdaftar di site ini", komponen: "Jenis part pada master", problem: "Kerusakan yang bisa dipilih", kategori: "Kategori unit pada master" };

/** Indonesian decimal input: "8,5" and "1.240,5" parse like "8.5". NaN when not a number. */
function parseDecimalId(value: string): number {
  const text = value.trim().replace(/\s/g, "");
  if (!text) return NaN;
  return Number(text.includes(",") ? text.replace(/\./g, "").replace(",", ".") : text);
}

function focusMasterField(id: string) {
  requestAnimationFrame(() => {
    const input = document.getElementById(id) as HTMLInputElement | null;
    input?.focus();
    input?.select();
  });
}

const TAB_META: Record<Tab, { label: string; noun: string }> = {
  unit: { label: "Unit", noun: "unit" },
  komponen: { label: "Part", noun: "part" },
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
  const masterFile = useRef<HTMLInputElement>(null);
  const [pendingMaster, setPendingMaster] = useState<{ fileName: string; data: MasterUpload; count: number; errors: string[] } | null>(null);
  const [masterError, setMasterError] = useState<string | null>(null);
  const [masterBusy, setMasterBusy] = useState(false);
  const [masterReview, setMasterReview] = useState<{ groups: { label: string; total: number; added: number; duplicate: number }[]; errors: string[]; canImport: boolean } | null>(null);
  async function pickMaster(list: FileList | null) {
    const f = list?.[0];
    if (!f) return;
    setMasterError(null);
    setMasterReview(null);
    setMasterBusy(true);
    try {
      if (f.size > 20_000_000) throw new Error("File Excel terlalu besar (maksimal 20 MB).");
      const result = await parseMasterWorkbook(await f.arrayBuffer());
      setPendingMaster({ fileName: f.name, data: result.data, count: result.count, errors: result.errors });
      if (!result.errors.length && result.count) {
        try {
          setMasterReview(await previewMasters({ data: { site, data: result.data } }));
        } catch (error) {
          setMasterReview({ groups: [], errors: [adminErrorMessage(error) || "Tinjauan server gagal. Coba lagi."], canImport: false });
        }
      }
    } catch (error) {
      setPendingMaster({ fileName: f.name, data: { units: [], components: [], problems: [], categories: [] }, count: 0, errors: [error instanceof Error ? error.message : "File Excel tidak bisa dibaca."] });
    } finally {
      setMasterBusy(false);
      if (masterFile.current) masterFile.current.value = "";
    }
  }
  async function submitMaster() {
    if (!pendingMaster || pendingMaster.errors.length || !masterReview?.canImport || masterBusy) return;
    setMasterBusy(true);
    try {
      const result = await importMasters({ data: { site, data: pendingMaster.data } });
      setPendingMaster(null);
      if (!result.ok) { setMasterError(result.message); return; }
      setMasterError(null);
      showToast(result.message);
      await router.invalidate();
    } catch (error) {
      setPendingMaster(null);
      setMasterError(adminErrorMessage(error));
    } finally {
      setMasterBusy(false);
    }
  }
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

  const masterData: MasterUpload = {
    units: data.units.map((v) => ({ cn: v.cn, model: v.model, eqType: v.eqType, kategori: v.kategori, section: v.section, status: v.status === "Nonaktif" ? "Nonaktif" : "Aktif", avgOverride: v.avgOverride })),
    components: data.components.map((v) => ({ nama: v.nama, spoHm: v.spoHm, brand: v.brand, status: v.status === "Nonaktif" ? "Nonaktif" : "Aktif" })),
    problems: data.problems.map((v) => ({ nama: v.nama })),
    categories: data.categories.map((v) => ({ nama: v.nama, avgHmHari: v.avgHmHari })),
  };
  const cards = [
    { id: "unit" as const, label: "Total Unit", count: data.units.length, icon: Layers3, tone: "steel" as const },
    { id: "komponen" as const, label: "Part", count: data.components.length, icon: Wrench, tone: "ok" as const },
    { id: "problem" as const, label: "Kerusakan", count: data.problems.length, icon: AlertTriangle, tone: "prepare" as const },
    { id: "kategori" as const, label: "Kategori", count: data.categories.length, icon: Tags, tone: "neutral" as const },
  ];
  const belumDicatatCount = data.units.filter((item) => item.status === "Aktif" && !noted.has(item.cn)).length;
  const currentCount = tab === "unit" ? units.length : tab === "komponen" ? components.length : tab === "problem" ? problems.length : categories.length;
  const belumAktif = search.catatan === "belum";
  const masterFilterButtons = <>
            {tab === "unit" ? (
              <button type="button" aria-pressed={belumAktif} aria-label={`Belum dicatat, ${belumDicatatCount} unit${belumAktif ? ", filter aktif" : ""}`}
                className={`${btnSecondary} min-h-11 min-w-0 self-end justify-center gap-1.5 px-2.5 lg:min-h-10 lg:!w-52 lg:justify-self-end ${belumAktif ? "!border-amber/50 !bg-amber-bg font-semibold !text-amber" : ""}`}
                onClick={() => navigate({ search: { catatan: belumAktif ? undefined : "belum" }, replace: true })}>
                <ListFilter className="h-4 w-4 shrink-0" aria-hidden="true" /> Belum dicatat <span className="tabular-nums">({belumDicatatCount.toLocaleString("id-ID")})</span>{belumAktif ? <span aria-hidden="true">✓</span> : null}
              </button>
            ) : null}
            {(q || (tab === "unit" && belumAktif)) ? (
              <button type="button" className={`${btnSecondary} min-h-11 min-w-0 self-end justify-center gap-1.5 px-2.5 lg:min-h-10 lg:!w-40 lg:justify-self-end`} aria-label="Atur ulang filter" title="Atur ulang filter"
                onClick={() => { setQuery(""); if (search.catatan) navigate({ search: { catatan: undefined }, replace: true }); }}>
                <RotateCcw className="h-4 w-4" aria-hidden="true" /> Atur ulang
              </button>
            ) : null}
            </>;

  return (
    <div className="min-w-0 space-y-3 sm:space-y-4">
      <PageHeader icon={PageIcon} eyebrow="Data induk" title="Data Master"
        description={<>Unit, part, kerusakan, dan kategori · {data.units.length.toLocaleString("id-ID")} unit.</>}
        actions={<>
          {isAdmin ? (
            <button type="button" aria-label={`Tambah ${TAB_META[tab].noun}`} title={`Tambah ${TAB_META[tab].noun}`} className={`${btnPrimary} min-h-11 min-w-0 gap-1.5 px-3 lg:min-h-10`} onClick={() => {
              setNotice(null);
              if (tab === "unit") setUnit("new");
              if (tab === "komponen") setComponent("new");
              if (tab === "problem") setProblem("new");
              if (tab === "kategori") setCategory("new");
            }}>
              <Plus className="h-4 w-4 shrink-0" aria-hidden="true" /> Tambah {TAB_META[tab].noun}
            </button>
          ) : null}
        </>} />

      <BentoGrid role="group" aria-label="Ringkasan data master" className="auto-rows-fr gap-3">
        {cards.map((card) => (
          <KpiCard key={card.id} pressed={tab === card.id} onClick={() => { setTab(card.id); setQuery(""); }}
            icon={card.icon} tone={card.tone} label={card.label} value={card.count.toLocaleString("id-ID")} unit={card.id === "problem" ? "jenis" : TAB_META[card.id].noun} hint={KPI_HINT[card.id]} />
        ))}
      </BentoGrid>

      <div className="min-w-0 rounded-2xl border border-line bg-card p-2.5">
          <Tabs value={tab} onValueChange={(value) => { setTab(value as Tab); setQuery(""); }}>
            <TabsList aria-label="Jenis data master" className="grid auto-cols-fr grid-cols-2 gap-1 overflow-visible sm:grid-cols-4 [&>*]:w-full">
              {(["unit", "komponen", "problem", "kategori"] as const).map((id) => (
                <TabsTrigger key={id} value={id} title={`${TAB_META[id].label} (${cards.find((card) => card.id === id)?.count.toLocaleString("id-ID") ?? 0})`} className="min-h-11 min-w-0 whitespace-normal px-1 text-center lg:min-h-10 sm:px-3">{TAB_META[id].label} <span className="tabular-nums text-muted">({cards.find((card) => card.id === id)?.count.toLocaleString("id-ID") ?? 0})</span></TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
      </div>
      <section aria-label="Pencarian data master" className="sticky top-16 z-30 min-w-0 bg-bg pb-2 before:absolute before:inset-x-0 before:-top-8 before:h-8 before:bg-bg before:content-[''] lg:top-[65px]">
        <div className="rounded-2xl border border-line bg-card p-2.5">
          <Toolbar className="[&>div:last-child]:max-lg:hidden"
            search={
              <label className="block min-w-0">
                <span className="mb-1 block text-[13px] font-medium text-ink">Cari {TAB_META[tab].noun}</span>
                <span className="relative block min-w-0">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                <Input className="w-full pl-9" type="search" placeholder={tab === "unit" ? "Cari unit, model, section..." : `Cari ${TAB_META[tab].noun}...`} value={query} onChange={(event) => setQuery(event.target.value)} />
                </span>
              </label>
            }
            filters={<div className="hidden lg:contents">{masterFilterButtons}</div>}
          />
        </div>
      </section>
      {(tab === "unit" || q) ? <div className="grid min-w-0 grid-cols-2 gap-2 lg:hidden [&>*:only-child]:col-span-2 [&_button]:w-full">{masterFilterButtons}</div> : null}
          {(q || (tab === "unit" && search.catatan === "belum")) ? (
            <ChipRow>
              {q ? <span title={query} className="inline-flex min-h-11 max-w-full items-center break-words rounded-lg border border-line bg-soft px-2.5 text-xs font-medium text-ink lg:min-h-10">Cari: {query}</span> : null}
              {tab === "unit" && search.catatan === "belum" ? <span className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-lg border border-amber/40 bg-amber-bg px-2.5 text-xs font-semibold text-amber lg:min-h-10">Belum dicatat ({belumDicatatCount.toLocaleString("id-ID")} unit)</span> : null}
            </ChipRow>
          ) : null}
      <details className="group rounded-2xl border border-line bg-card" aria-label="Kelola Excel Data Master">
        <summary className="flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
          <span className="min-w-0">
            <span className="block text-[15px] font-semibold text-ink">Excel master</span>
            <span className="mt-0.5 block text-xs text-muted">Unduh, template, dan impor unit, part, kerusakan, dan kategori.</span>
          </span>
          <span className="flex shrink-0 items-center gap-2 whitespace-nowrap text-xs text-muted">Format Excel (.xlsx) · maksimal 2.000 baris <span aria-hidden="true" className="transition-transform group-open:rotate-180">⌄</span></span>
        </summary>
        <div className="grid min-w-0 grid-cols-2 gap-2 border-t border-line p-3 sm:flex sm:flex-wrap sm:justify-end [&>*]:min-w-0 [&_button]:w-full [&_button]:justify-center sm:[&_button]:w-48 [&>button:last-of-type:nth-of-type(odd)]:col-span-2 sm:[&>button:last-of-type:nth-of-type(odd)]:col-span-1">
          <button type="button" aria-label="Unduh semua data master" title="Unduh semua data master" className={`${btnSecondary} min-h-11 min-w-0 justify-center gap-1.5 lg:min-h-10`}
            onClick={() => void downloadMasterWorkbook(masterData, site).catch(() => setMasterError("Unduhan Data Master gagal dibuat."))}>
            <Download className="size-4 shrink-0" aria-hidden="true" /> Unduh Excel
          </button>
          <button type="button" aria-label="Unduh template master" title="Unduh template master" className={`${btnSecondary} min-h-11 min-w-0 justify-center gap-1.5 lg:min-h-10`}
            onClick={() => void downloadMasterTemplate().catch(() => setMasterError("Template Master Data gagal dibuat."))}>
            <FileDown className="size-4 shrink-0" aria-hidden="true" /> Unduh template
          </button>
          {isAdmin ? <button type="button" aria-label="Impor Excel master" title="Impor Excel master" className={`${btnSecondary} min-h-11 min-w-0 justify-center gap-1.5 lg:min-h-10`}
            disabled={masterBusy} onClick={() => masterFile.current?.click()}>
            <Upload className="size-4 shrink-0" aria-hidden="true" /> {masterBusy ? "Memproses…" : "Impor Excel"}
          </button> : null}
          <input ref={masterFile} type="file" accept=".xlsx,.xls" className="hidden"
            onChange={(event) => void pickMaster(event.target.files)}/>
        </div>
      </details>
      {masterError ? <Alert tone="danger" title="Impor data master belum berhasil">{masterError}</Alert> : null}
      <ImportReviewDialog
        open={pendingMaster !== null}
        title="Tinjau impor data master"
        fileName={pendingMaster?.fileName ?? ""}
        siteName={site}
        groups={masterReview?.groups ?? []}
        samples={pendingMaster ? [
          ...pendingMaster.data.units.slice(0, 3).map((v) => `Unit: ${v.cn} · ${v.model} · ${v.section}`),
          ...pendingMaster.data.components.slice(0, 3).map((v) => `Part: ${v.nama} · target ${formatHm(v.spoHm)} HM`),
          ...pendingMaster.data.problems.slice(0, 2).map((v) => `Kerusakan: ${v.nama}`),
          ...pendingMaster.data.categories.slice(0, 2).map((v) => `Kategori: ${v.nama} · ${formatAvg(v.avgHmHari)} HM/hari`),
        ] : []}
        errors={[...(pendingMaster?.errors ?? []), ...(masterReview?.errors ?? [])]}
        busy={masterBusy}
        reviewing={Boolean(pendingMaster?.count) && !pendingMaster?.errors.length && masterReview === null}
        onClose={() => { setPendingMaster(null); setMasterReview(null); }}
        onConfirm={() => void submitMaster()}
      />
      <div className="flex min-w-0 items-center justify-between gap-2">
        <h2 className="min-w-0 text-[15px] font-semibold text-ink sm:text-base">Daftar {TAB_META[tab].noun}</h2>
        <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-muted">{currentCount.toLocaleString("id-ID")} hasil</span>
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
          <UnitTable units={units} noted={noted} isAdmin={isAdmin} onEdit={setUnit} key={`${q}|${search.catatan ?? ""}`} />
        )
      ) : null}

      {tab === "komponen" ? (
        components.length === 0 ? (
          <MasterEmpty tab="komponen" filtered={Boolean(q)} rawEmpty={data.components.length === 0} isAdmin={isAdmin} onAdd={() => { setNotice(null); setComponent("new"); }} />
        ) : (
          <PagedMasterList key="komponen" items={components} noun="part" render={(item) => (
            <>
              <div className="flex min-w-0 flex-1 flex-col gap-2.5 p-3">
                <div className="flex min-w-0 items-start justify-between gap-2">
                  <p title={item.nama} className="min-w-0 break-words text-[15px] font-semibold leading-snug text-ink">{item.nama}</p>
                  <Badge tone={item.status === "Aktif" ? "ok" : "danger"} className="shrink-0 whitespace-nowrap">{item.status}</Badge>
                </div>
                <dl className="mt-auto grid grid-cols-3 divide-x divide-line border-y border-line text-xs [&>div]:min-w-0 [&>div]:px-3 [&>div]:py-2.5 [&>div:first-child]:pl-0">
                  <div><dt className="break-words text-[11px] font-medium text-muted">Target HM</dt><dd className="mt-0.5 break-words text-sm font-bold tabular-nums text-steel" title={`${formatHm(item.spoHm)} HM`}>{formatHm(item.spoHm)} HM</dd></div>
                  <div><dt className="break-words text-[11px] font-medium text-muted">Merek</dt><dd className="mt-0.5 break-words" title={item.brand || undefined}>{item.brand || "Belum diisi"}</dd></div>
                  <div><dt className="break-words text-[11px] font-medium text-muted">Terpasang</dt><dd className="mt-0.5 break-words text-sm font-bold tabular-nums text-ink">{data.parts.filter((part) => part.aktif && part.komponen === item.nama).length.toLocaleString("id-ID")} <span className="text-[11px] font-medium text-muted">unit</span></dd></div>
                </dl>
              </div>
              {isAdmin ? <CardActions><RowAction kind="edit" aria-label={`Ubah part ${item.nama}`} onClick={() => setComponent(item)} /></CardActions> : null}
            </>
          )} />
        )
      ) : null}

      {tab === "problem" ? (
        problems.length === 0 ? (
          <MasterEmpty tab="problem" filtered={Boolean(q)} rawEmpty={data.problems.length === 0} isAdmin={isAdmin} onAdd={() => { setNotice(null); setProblem("new"); }} />
        ) : (
          <PagedMasterList key="problem" items={problems} noun="kerusakan" render={(item) => (
            <>
              <div className="flex min-w-0 flex-1 flex-col gap-2.5 p-3">
                <p title={item.nama} className="min-w-0 break-words text-[15px] font-semibold leading-snug text-ink">{item.nama}</p>
                <dl className="mt-auto grid grid-cols-3 divide-x divide-line border-y border-line text-xs [&>div]:min-w-0 [&>div]:px-3 [&>div]:py-2.5 [&>div:first-child]:pl-0">
                  <div><dt className="break-words text-[11px] font-medium text-muted">Dipakai di catatan</dt><dd className="mt-0.5 break-words text-sm font-bold tabular-nums text-ink">{data.events.filter((event) => event.problem === item.nama).length.toLocaleString("id-ID")} <span className="text-[11px] font-medium text-muted">kali</span></dd></div>
                  <div><dt className="break-words text-[11px] font-medium text-muted">Unit terdampak</dt><dd className="mt-0.5 break-words text-sm font-bold tabular-nums text-ink">{new Set(data.events.filter((event) => event.problem === item.nama).map((event) => event.cn)).size.toLocaleString("id-ID")} <span className="text-[11px] font-medium text-muted">unit</span></dd></div>
                  <div><dt className="break-words text-[11px] font-medium text-muted">Terakhir dipakai</dt><dd className="mt-0.5 break-words text-sm font-bold tabular-nums text-ink">{data.events.filter((event) => event.problem === item.nama).map((event) => event.tanggal).sort().at(-1) ?? "Belum pernah"}</dd></div>
                </dl>
              </div>
              {isAdmin ? <CardActions><RowAction kind="edit" aria-label={`Ubah kerusakan ${item.nama}`} onClick={() => setProblem(item)} /></CardActions> : null}
            </>
          )} />
        )
      ) : null}

      {tab === "kategori" ? (
        categories.length === 0 ? (
          <MasterEmpty tab="kategori" filtered={Boolean(q)} rawEmpty={data.categories.length === 0} isAdmin={isAdmin} onAdd={() => { setNotice(null); setCategory("new"); }} />
        ) : (
          <PagedMasterList key="kategori" items={categories} noun="kategori" render={(item) => (
            <>
              <div className="flex min-w-0 flex-1 flex-col gap-2.5 p-3">
                <p title={item.nama} className="min-w-0 break-words text-[15px] font-semibold leading-snug text-ink">{item.nama}</p>
                <dl className="mt-auto grid grid-cols-3 divide-x divide-line border-y border-line text-xs [&>div]:min-w-0 [&>div]:px-3 [&>div]:py-2.5 [&>div:first-child]:pl-0">
                  <div><dt className="break-words text-[11px] font-medium text-muted">Rata-rata HM per hari</dt><dd className="mt-0.5 break-words text-sm font-bold tabular-nums text-steel" title={`${formatAvg(item.avgHmHari)} HM/hari`}>{formatAvg(item.avgHmHari)} HM/hari</dd></div>
                  <div><dt className="break-words text-[11px] font-medium text-muted">Unit kategori ini</dt><dd className="mt-0.5 break-words text-sm font-bold tabular-nums text-ink">{data.units.filter((unit) => unit.kategori === item.nama).length.toLocaleString("id-ID")} <span className="text-[11px] font-medium text-muted">unit</span></dd></div>
                  <div><dt className="break-words text-[11px] font-medium text-muted">Porsi dari semua unit</dt><dd className="mt-0.5 break-words text-sm font-bold tabular-nums text-ink">{data.units.length ? (data.units.filter((unit) => unit.kategori === item.nama).length / data.units.length * 100).toLocaleString("id-ID", { maximumFractionDigits: 1 }) : "0"} <span className="text-[11px] font-medium text-muted">%</span></dd></div>
                </dl>
              </div>
              {isAdmin ? <CardActions><RowAction kind="edit" aria-label={`Ubah kategori ${item.nama}`} onClick={() => setCategory(item)} /></CardActions> : null}
            </>
          )} />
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

function PaginationBar({ total, start, end, page, pageCount, perPage, onPage, onPerPage, noun }: {
  total: number; start: number; end: number; page: number; pageCount: number; perPage: number;
  onPage: (page: number) => void; onPerPage: (size: number) => void; noun: string;
}) {
  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2.5 sm:px-4">
      <p className="min-w-0 text-xs tabular-nums text-muted" aria-live="polite">{start.toLocaleString("id-ID")}–{end.toLocaleString("id-ID")} dari {total.toLocaleString("id-ID")} {noun}</p>
      <PageControls page={page} pageCount={pageCount} perPage={perPage} sizes={[10, 20, 50]} noun="Baris" onPage={onPage} onPerPage={onPerPage} />
    </div>
  );
}

function PagedMasterList<T>({ items, noun, render }: { items: T[]; noun: string; render: (item: T) => ReactNode }) {
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const pageCount = Math.max(1, Math.ceil(items.length / perPage));
  const currentPage = Math.min(page, pageCount);
  const start = items.length ? (currentPage - 1) * perPage + 1 : 0;
  const end = Math.min(currentPage * perPage, items.length);
  const visible = items.slice(start ? start - 1 : 0, end);
  return (
    <div className="min-w-0 space-y-3">
      <ul className="grid min-w-0 grid-cols-1 items-stretch gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {visible.map((item, index) => (
          <li key={start + index} className="h-full min-w-0">
            <Card className="flex h-full min-w-0 flex-col overflow-hidden p-0 transition-colors hover:border-steel/40">
              {render(item)}
            </Card>
          </li>
        ))}
      </ul>
      <div className="overflow-hidden rounded-2xl border border-line bg-card [&>div]:border-t-0">
        <PaginationBar total={items.length} start={start} end={end} page={currentPage} pageCount={pageCount} perPage={perPage}
          noun={noun} onPage={setPage} onPerPage={(value) => { setPerPage(value); setPage(1); }} />
      </div>
    </div>
  );
}

function UnitTable({ units, noted, isAdmin, onEdit }: {
  units: UnitRec[]; noted: Set<string>; isAdmin: boolean; onEdit: (unit: UnitRec) => void;
}) {
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [selected, setSelected] = useState<UnitRec | null>(null);
  const pageCount = Math.max(1, Math.ceil(units.length / perPage));
  const currentPage = Math.min(page, pageCount);
  const start = units.length ? (currentPage - 1) * perPage + 1 : 0;
  const end = Math.min(currentPage * perPage, units.length);
  const visible = units.slice(start ? start - 1 : 0, end);
  const catatan = (item: UnitRec) => noted.has(item.cn) ? "Sudah dicatat" : "Belum dicatat";
  return (
    <>
      <div className="min-w-0 overflow-hidden rounded-2xl border border-line bg-card">
        <div className="grid min-w-0 gap-2 bg-soft/30 p-3 md:hidden" aria-label="Daftar unit mobile">
          {visible.map((item) => (
            <ListRow key={item.cn} className="h-auto"
              title={<span className="font-mono">{item.cn}</span>}
              meta={[item.model, item.kategori, item.section || item.site].filter(Boolean).join(" · ") || "Data belum lengkap"}
              badge={<Badge tone={catatan(item) === "Belum dicatat" ? "warning" : "ok"} className="shrink-0 whitespace-nowrap">{catatan(item)}</Badge>}
              actions={<>
                <RowAction kind="view" aria-label={`Lihat detail unit ${item.cn}`} onClick={() => setSelected(item)} />
                {isAdmin ? <RowAction kind="edit" aria-label={`Ubah unit ${item.cn}`} onClick={() => onEdit(item)} /> : null}
              </>}
            />
          ))}
        </div>
        <div className="hidden max-h-[calc(100dvh-20rem)] min-w-0 scroll-pt-10 overflow-auto pb-2 md:block" role="region" aria-label="Tabel data master unit" tabIndex={0}>
          <table className="w-full min-w-[34rem] table-fixed text-left text-[13px] lg:min-w-[46rem] xl:min-w-[54rem]"><colgroup><col className="hidden w-12 lg:table-column"/><col/><col/><col className="hidden lg:table-column"/><col className="hidden xl:table-column"/><col className="w-28"/><col className="hidden w-36 lg:table-column"/><col className="w-44"/></colgroup>
            <thead className="sticky top-0 z-30 bg-soft text-[11px] text-muted">
              <tr>
                <th scope="col" className="hidden h-10 w-12 px-3 py-2 font-semibold lg:table-cell">No</th>
                <th scope="col" className="h-10 px-3 py-2 font-semibold">Kode unit</th>
                <th scope="col" className="h-10 px-3 py-2 font-semibold">Model</th>
                <th scope="col" className="hidden h-10 px-3 py-2 font-semibold lg:table-cell">Kategori</th>
                <th scope="col" className="hidden h-10 px-3 py-2 font-semibold xl:table-cell">Section</th>
                <th scope="col" className="h-10 px-3 py-2 font-semibold">Status</th>
                <th scope="col" className="hidden h-10 px-3 py-2 font-semibold lg:table-cell">Catatan</th>
                <th scope="col" className="sticky right-0 z-40 shadow-[-12px_0_12px_-12px_rgb(0_0_0/0.25)] h-10 border-l border-line bg-soft px-3 py-2 text-right font-semibold">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((item, index) => (
                <tr key={item.cn} className="border-t border-line/70 even:bg-soft/30 hover:bg-soft">
                  <td className="hidden px-3 py-2 tabular-nums text-muted lg:table-cell">{start + index}</td>
                  <td className="break-words px-3 py-2 font-mono font-bold text-steel" title={item.cn}>{item.cn}</td>
                  <td className="break-words px-3 py-2" title={item.model || item.eqType || undefined}>{item.model || item.eqType || "-"}</td>
                  <td className="hidden break-words px-3 py-2 text-muted lg:table-cell" title={item.kategori || undefined}>{item.kategori || "-"}</td>
                  <td className="hidden break-words px-3 py-2 text-muted xl:table-cell" title={item.section || item.site || undefined}>{item.section || item.site || "-"}</td>
                  <td className="px-3 py-2"><Badge tone={item.status === "Aktif" ? "ok" : "danger"} className="whitespace-nowrap">{item.status}</Badge></td>
                  <td className="hidden px-3 py-2 lg:table-cell"><Badge tone={catatan(item) === "Belum dicatat" ? "warning" : "ok"} className="whitespace-nowrap">{catatan(item)}</Badge></td>
                  <td className="sticky right-0 z-10 shadow-[-12px_0_12px_-12px_rgb(0_0_0/0.25)] border-l border-line bg-card px-3 py-2">
                    <div className="grid grid-cols-2 items-stretch gap-1.5 [&>*:only-child]:col-span-2 [&_button]:w-full [&_button]:justify-center">
                      <RowAction kind="view" aria-label={`Lihat detail unit ${item.cn}`} onClick={() => setSelected(item)} />
                      {isAdmin ? <RowAction kind="edit" aria-label={`Ubah unit ${item.cn}`} onClick={() => onEdit(item)} /> : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <PaginationBar total={units.length} start={start} end={end} page={currentPage} pageCount={pageCount} perPage={perPage}
          noun="unit" onPage={setPage} onPerPage={(value) => { setPerPage(value); setPage(1); }} />
      </div>
      <Modal open={selected !== null} size="lg" title={selected ? `Detail unit · ${selected.cn}` : "Detail unit"}
        description={selected ? [selected.model, selected.kategori].filter(Boolean).join(" · ") : undefined} onClose={() => setSelected(null)}>
        {selected ? (
          <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
            {([
              ["Kode unit", selected.cn],
              ["Model", selected.model || "-"],
              ["Tipe alat", selected.eqType || "-"],
              ["Kategori", selected.kategori || "-"],
              ["Lokasi", selected.site || "-"],
              ["Section", selected.section || "-"],
              ["HM/hari khusus", selected.avgOverride == null ? "-" : formatAvg(selected.avgOverride)],
              ["Status", selected.status],
              ["Catatan", catatan(selected)],
            ] as [string, string][]).map(([label, value]) => (
              <div key={label} className="min-w-0 rounded-xl bg-soft/50 px-3 py-2.5">
                <dt className="text-[11px] leading-tight text-muted">{label}</dt>
                <dd className="mt-0.5 break-words text-sm font-semibold leading-snug text-ink" title={value}>{value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </Modal>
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
  const [fieldErrors, setFieldErrors] = useState<{ cn?: string; avg?: string }>({});
  const measuredAvg = source ? measured.find((item) => item.cn === source.cn)?.avg : null;
  return (
    <Modal key={source?.cn ?? "new-unit"} open={draft != null} title={source ? "Ubah unit" : "Unit baru"} onClose={onClose}>
      {error ? <Alert tone="danger" title="Tidak tersimpan" className="mb-3">{error}</Alert> : null}
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          const avgValue = avg.trim() === "" ? null : parseDecimalId(avg);
          const errors: { cn?: string; avg?: string } = {};
          if (!cn.trim()) errors.cn = "CN unit wajib diisi.";
          if (avgValue != null && (!Number.isFinite(avgValue) || avgValue <= 0)) errors.avg = "HM per hari harus angka lebih dari 0, contoh 8,5. Kosongkan kalau ikut rata-rata kategori.";
          setFieldErrors(errors);
          if (errors.cn) { focusMasterField("master-unit-cn"); return; }
          if (errors.avg) { focusMasterField("master-unit-avg"); return; }
          onSave({
            originalCn: source?.cn ?? "",
            cn: cn.trim(),
            model,
            eqType: kategori || eqType,
            kategori,
            section,
            status,
            avgOverride: avgValue,
          });
        }}
      >
        <FormGrid>
        <Field label="CN unit" error={fieldErrors.cn}>
          <Input className="min-h-11 lg:min-h-10" id="master-unit-cn" aria-required="true" value={cn} onChange={(event) => { setCn(event.target.value); setFieldErrors((e) => ({ ...e, cn: undefined })); }} />
        </Field>
        <Field label="Model">
          <Input className="min-h-11 lg:min-h-10" value={model} onChange={(event) => setModel(event.target.value)} />
        </Field>
        <SelectField triggerClassName="min-h-11 lg:min-h-10"
          label="Kategori"
          value={kategori}
          onChange={(next) => {
            setKategori(next);
            setKategoriManual(true);
          }}
          options={[
            { value: "", label: "Belum diisi" },
            ...(kategori && !categories.some((item) => item.nama === kategori) ? [{ value: kategori, label: `${kategori} · baru` }] : []),
            ...categories.map((item) => ({ value: item.nama, label: `${item.nama} · ${formatAvg(item.avgHmHari)} HM/hari` })),
          ]}
        />
        <KategoriHint eqType={eqType} kategori={kategori} manual={kategoriManual} categories={categories} onUse={(nama) => {
          setKategori(nama);
          setKategoriManual(false);
        }} />
        <Field label="Section">
          <Input className="min-h-11 lg:min-h-10" value={section} onChange={(event) => setSection(event.target.value)} />
        </Field>
        <SelectField triggerClassName="min-h-11 lg:min-h-10"
          label="Status"
          value={status}
          onChange={setStatus}
          options={[
            { value: "Aktif", label: "Aktif" },
            { value: "Nonaktif", label: "Nonaktif" },
          ]}
        />
        <Field label="HM/hari khusus (opsional)" error={fieldErrors.avg}>
          <Input className="min-h-11 lg:min-h-10" id="master-unit-avg" inputMode="decimal" placeholder="Kosongkan jika ikut kategori" value={avg} onChange={(event) => { setAvg(event.target.value); setFieldErrors((e) => ({ ...e, avg: undefined })); }} />
        </Field>
        {measuredAvg != null && (
          <p className="text-xs text-muted">
            Dari catatan: {formatAvg(measuredAvg)} HM/hari.
          </p>
        )}
        </FormGrid>
        <DialogFooter className={source ? "grid-cols-3 lg:flex" : undefined}>
          {source ? <DeleteButton showLabel label="Hapus" title={`Hapus unit ${source.cn}?`} description="Hanya bisa jika unit belum punya catatan." onConfirm={() => onDelete(source.cn)} /> : null}
          <Button type="button" variant="secondary" disabled={busy} onClick={onClose}>Batal</Button>
          <Button type="submit" variant="primary" loading={busy}>Simpan</Button>
        </DialogFooter>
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
  const [fieldErrors, setFieldErrors] = useState<{ nama?: string; spo?: string }>({});
  return (
    <Modal key={source?.id ?? "new-comp"} open={draft != null} title={source ? "Ubah part" : "Part baru"} onClose={onClose}>
      {error ? <Alert tone="danger" title="Tidak tersimpan" className="mb-3">{error}</Alert> : null}
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          const spoValue = parseDecimalId(spo);
          const errors: { nama?: string; spo?: string } = {};
          if (!nama.trim()) errors.nama = "Nama part wajib diisi.";
          if (!Number.isFinite(spoValue) || spoValue <= 0) errors.spo = "Target HM wajib diisi angka lebih dari 0.";
          setFieldErrors(errors);
          if (errors.nama) { focusMasterField("master-part-nama"); return; }
          if (errors.spo) { focusMasterField("master-part-target"); return; }
          onSave({ id: source?.id ?? null, nama: nama.trim(), spoHm: spoValue, brand, status });
        }}
      >
        <FormGrid>
        <Field label="Nama" error={fieldErrors.nama}>
          <Input className="min-h-11 lg:min-h-10" id="master-part-nama" aria-required="true" value={nama} onChange={(event) => { setNama(event.target.value); setFieldErrors((e) => ({ ...e, nama: undefined })); }} />
        </Field>
        <Field label="Target HM" error={fieldErrors.spo}>
          <Input className="min-h-11 lg:min-h-10" id="master-part-target" aria-required="true" inputMode="numeric" value={spo} onChange={(event) => { setSpo(event.target.value.replace(/[^\d]/g, "")); setFieldErrors((e) => ({ ...e, spo: undefined })); }} />
        </Field>
        <Field label="Merek">
          <Input className="min-h-11 lg:min-h-10" value={brand} onChange={(event) => setBrand(event.target.value)} />
        </Field>
        <SelectField triggerClassName="min-h-11 lg:min-h-10"
          label="Status"
          value={status}
          onChange={setStatus}
          options={[
            { value: "Aktif", label: "Aktif" },
            { value: "Nonaktif", label: "Nonaktif" },
          ]}
        />
        <p className="text-xs text-pretty text-muted sm:col-span-2">Target HM: perkiraan jam pakai part. Ganti nama ikut mengubah catatan lama.</p>
        </FormGrid>
        <DialogFooter>
          <Button type="button" variant="secondary" disabled={busy} onClick={onClose}>Batal</Button>
          <Button type="submit" variant="primary" loading={busy}>Simpan</Button>
        </DialogFooter>
        {source ? <div className="mt-2"><DeleteButton showLabel label="Hapus" title={`Hapus part ${source.nama}?`} description="Hanya bisa jika part belum pernah dicatat." onConfirm={() => onDelete(source.id)} /></div> : null}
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
  const [namaError, setNamaError] = useState<string | null>(null);
  return (
    <Modal key={source?.id ?? "new-problem"} open={draft != null} title={source ? `Ubah ${title.toLowerCase()}` : `${title} baru`} onClose={onClose}>
      {error ? <Alert tone="danger" title="Tidak tersimpan" className="mb-3">{error}</Alert> : null}
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!nama.trim()) {
            setNamaError(`Nama ${title.toLowerCase()} wajib diisi.`);
            focusMasterField("master-nama");
            return;
          }
          onSave({ id: source?.id ?? null, nama: nama.trim() });
        }}
      >
        <FormGrid>
        <Field label="Nama" error={namaError}>
          <Input className="min-h-11 lg:min-h-10" id="master-nama" aria-required="true" value={nama} onChange={(event) => { setNama(event.target.value); setNamaError(null); }} />
        </Field>
        </FormGrid>
        <DialogFooter>
          <Button type="button" variant="secondary" disabled={busy} onClick={onClose}>Batal</Button>
          <Button type="submit" variant="primary" loading={busy}>Simpan</Button>
        </DialogFooter>
        {source ? <div className="mt-2"><DeleteButton showLabel label="Hapus" title={`Hapus kerusakan ${source.nama}?`} description="Hanya bisa jika kerusakan ini tidak dipakai catatan." onConfirm={() => onDelete(source.id)} /></div> : null}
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
  const [fieldErrors, setFieldErrors] = useState<{ nama?: string; avg?: string }>({});
  return (
    <Modal key={source?.id ?? "new-cat"} open={draft != null} title={source ? "Ubah kategori" : "Kategori baru"} onClose={onClose}>
      {error ? <Alert tone="danger" title="Tidak tersimpan" className="mb-3">{error}</Alert> : null}
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          const avgValue = parseDecimalId(avg);
          const errors: { nama?: string; avg?: string } = {};
          if (!nama.trim()) errors.nama = "Nama kategori wajib diisi.";
          if (!Number.isFinite(avgValue) || avgValue <= 0) errors.avg = "Rata-rata HM/hari wajib diisi angka lebih dari 0, contoh 8,5.";
          setFieldErrors(errors);
          if (errors.nama) { focusMasterField("master-kategori-nama"); return; }
          if (errors.avg) { focusMasterField("master-kategori-avg"); return; }
          onSave({ id: source?.id ?? null, nama: nama.trim(), avgHmHari: avgValue });
        }}
      >
        <FormGrid>
        <Field label="Nama kategori" error={fieldErrors.nama}>
          <Input className="min-h-11 lg:min-h-10" id="master-kategori-nama" aria-required="true" value={nama} onChange={(event) => { setNama(event.target.value); setFieldErrors((e) => ({ ...e, nama: undefined })); }} />
        </Field>
        <Field label="Rata-rata HM/hari" error={fieldErrors.avg}>
          <Input className="min-h-11 lg:min-h-10" id="master-kategori-avg" aria-required="true" inputMode="decimal" value={avg} onChange={(event) => { setAvg(event.target.value); setFieldErrors((e) => ({ ...e, avg: undefined })); }} />
        </Field>
        <p className="text-xs text-pretty text-muted sm:col-span-2">Untuk jadwal ganti bila unit tanpa HM/hari sendiri.</p>
        </FormGrid>
        <DialogFooter>
          <Button type="button" variant="secondary" disabled={busy} onClick={onClose}>Batal</Button>
          <Button type="submit" variant="primary" loading={busy}>Simpan</Button>
        </DialogFooter>
        {source ? <div className="mt-2"><DeleteButton showLabel label="Hapus" title={`Hapus kategori ${source.nama}?`} description="Hanya bisa jika kategori tidak dipakai unit." onConfirm={() => onDelete(source.id)} /></div> : null}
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
  if (!eqType.trim()) return <p className="-mt-1 text-xs text-muted">Pilih kategori unit.</p>;
  if (!saran) return <p className="-mt-1 text-xs text-muted">Tidak ada saran kategori. Pilih sendiri.</p>;
  if (saran === kategori) return <p className="-mt-1 text-xs text-muted">Otomatis dari tipe alat: {saran}.</p>;
  return (
    <p className="-mt-1 text-xs text-muted">
      Saran dari tipe alat: {saran}.{" "}
      {manual ? (
        <button type="button" className="inline-flex min-h-11 items-center text-steel underline underline-offset-4 lg:min-h-10" onClick={() => onUse(saran)}>
          Pakai saran
        </button>
      ) : null}
    </p>
  );
}
