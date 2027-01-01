import { useMemo, useRef, useState } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import {
  FileCheck2,
  Upload,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  ChevronDown,
} from "lucide-react";
import { Button } from "@/components/button";
import { Alert } from "@/components/alert";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { MultiPicker } from "@/components/multi-picker";
import { DatePicker } from "@/components/date-picker";
import {
  parseHistoricalBook,
  type HistoricalRow,
  type ActivityDecision,
  type ActivityKind,
  type ProposedEvent,
  type ReconcileChange,
  type ReconcileGroup,
  type ReconcileStatus,
} from "@/lib/historical-reconcile";
import {
  applyHistoricalReconciliation,
  previewHistoricalReconciliation,
} from "@/lib/historical-reconcile-api";
import { adminErrorMessage, useIsAdmin, useSiteKode, useSiteName } from "@/lib/role";
import { formatDate, formatHm } from "@/lib/format";
import { syncAfterMutation } from "@/lib/mutation-sync";

const statusLabel: Record<ReconcileStatus, string> = {
  update: "Koreksi",
  insert: "Belum terinput",
  review: "Periksa manual",
  match: "Sesuai",
  "app-only": "Hanya aplikasi",
};
const statuses = Object.keys(statusLabel) as ReconcileStatus[];
const canSelect = (g: ReconcileGroup) => g.status === "update" || g.status === "insert";
const tone = {
  update: "steel",
  insert: "scheduled",
  review: "warning",
  match: "ok",
  "app-only": "neutral",
} as const;
const PAGE = 15;
const activityLabel: Record<ActivityKind, string> = {
  replace: "Replace Part",
  hm: "Catat HM",
  uncertain: "Perlu dicek",
  "app-only": "Tanpa Historical",
};
const activityTone = {
  replace: "scheduled",
  hm: "info",
  uncertain: "warning",
  "app-only": "neutral",
} as const;

function ActivityCorrection({
  group,
  partOptions,
  busy,
  onResolve,
}: {
  group: ReconcileGroup;
  partOptions: string[];
  busy: boolean;
  onResolve: (decision: ActivityDecision) => void;
}) {
  const [kind, setKind] = useState<"hm" | "replace" | null>(
    group.decision?.kind ?? (group.detectedParts.length ? "replace" : null),
  );
  const [parts, setParts] = useState<string[]>(group.decision?.parts ?? []);
  return (
    <details className="rounded-lg border border-line px-2 py-1.5">
      <summary className="cursor-pointer text-xs font-semibold text-steel">
        {group.decision ? "Ubah klasifikasi" : "Konfirmasi aktivitas"}
      </summary>
      <div className="mt-1.5 space-y-1.5">
        <p className="wrap-break-word text-xs text-muted">
          {group.source.map((r) => r.activity || "Aktivitas kosong").join(" | ")}
        </p>
        <div role="group" aria-label="Jenis catatan" className="grid grid-cols-2 gap-1">
          {(["hm", "replace"] as const).map((value) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant="secondary"
              full
              disabled={busy || (value === "hm" && group.detectedParts.length > 0)}
              aria-pressed={kind === value}
              onClick={() => setKind(value)}
              className={kind === value ? "border-steel bg-soft text-steel" : ""}
            >
              {activityLabel[value]}
            </Button>
          ))}
        </div>
        {kind === "replace" && (
          <MultiPicker
            value={parts}
            options={partOptions
              .filter((p) => !group.detectedParts.includes(p))
              .map((p) => ({ value: p, label: p }))}
            onChange={setParts}
            label={group.detectedParts.length ? "Komponen tambahan" : "Komponen diganti"}
            emptyLabel="Pilih komponen"
            guidance="Pilih hanya komponen yang benar-benar diganti."
          />
        )}
        <Button
          type="button"
          size="sm"
          variant="secondary"
          full
          disabled={
            busy || !kind || (kind === "replace" && !parts.length && !group.detectedParts.length)
          }
          onClick={() => {
            if (kind) onResolve({ key: group.key, kind, parts: kind === "replace" ? parts : [] });
          }}
        >
          Tinjau klasifikasi
        </Button>
      </div>
    </details>
  );
}

function EventValues({ event }: { event: ProposedEvent }) {
  return (
    <div className="min-w-0 wrap-break-word text-xs leading-normal">
      <p className="font-semibold text-ink">{event.komponen ?? "Catat HM"}</p>
      <p>
        {formatDate(event.tanggal)} · HM {formatHm(event.hm)}
      </p>
      <p>{event.problem ?? "Pekerjaan kosong"}</p>
      {event.mechanicName && <p className="text-muted">Mekanik: {event.mechanicName}</p>}
      {event.note && <p className="text-muted">{event.note}</p>}
    </div>
  );
}

/** Group identical proposed changes, so five parts with the same HM correction
 * need one comparison rather than five copies of the full before/after cards. */
function changeFields(change: ReconcileChange) {
  const { before, after } = change;
  if (!before) return [];
  const fields: { label: string; before: string; after: string }[] = [];
  const field = <T,>(
    label: string,
    old: T,
    next: T,
    format: (value: T) => string = (v) => String(v ?? "Kosong"),
  ) => {
    if (old !== next) fields.push({ label, before: format(old), after: format(next) });
  };
  field("Tanggal", before.tanggal, after.tanggal, formatDate);
  field("HM", before.hm, after.hm, formatHm);
  field("Pekerjaan", before.problem, after.problem);
  field("Komponen", before.komponen, after.komponen);
  field("Mekanik", before.mechanicName ?? null, after.mechanicName ?? null);
  field("Catatan", before.note ?? "", after.note ?? "");
  return fields;
}

function ChangeSummary({ changes }: { changes: ReconcileChange[] }) {
  const updates = new Map<string, { fields: ReturnType<typeof changeFields>; parts: string[] }>();
  const additions = new Map<string, { event: ProposedEvent; parts: string[] }>();
  for (const change of changes) {
    const part = change.after.komponen ?? "Catat HM";
    if (change.before) {
      const fields = changeFields(change);
      const key = JSON.stringify(fields);
      const group = updates.get(key) ?? { fields, parts: [] };
      group.parts.push(part);
      updates.set(key, group);
    } else {
      const key = JSON.stringify({ ...change.after, komponen: null });
      const group = additions.get(key) ?? { event: change.after, parts: [] };
      group.parts.push(part);
      additions.set(key, group);
    }
  }
  return (
    <div className="divide-y divide-line rounded-lg border border-line bg-soft/40">
      {[...updates.entries()].map(([key, { fields, parts }]) => (
        <div key={key} className="space-y-0.5 px-2 py-1.5 text-xs">
          <p className="wrap-break-word font-semibold">{parts.join(", ")}</p>
          <dl className="grid min-w-0 gap-x-3 gap-y-1 sm:grid-cols-2">
            {fields.map((f) => (
              <div
                key={f.label}
                className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-x-1.5"
              >
                <dt className="font-medium text-muted">{f.label}:</dt>
                <dd className="grid min-w-0 max-w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-1">
                  <span className="min-w-0 wrap-anywhere tabular-nums text-muted">
                    <span className="sr-only">Saat ini: </span>
                    {f.before || "Kosong"}
                  </span>
                  <ArrowRight className="mt-0.5 size-3.5 shrink-0 text-muted" aria-hidden="true" />
                  <span className="min-w-0 wrap-anywhere font-semibold tabular-nums text-steel">
                    <span className="sr-only">Usulan: </span>
                    {f.after || "Kosong"}
                  </span>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
      {[...additions.entries()].map(([key, { event, parts }]) => (
        <div key={key} className="space-y-0.5 px-2 py-1.5 text-xs leading-normal">
          <p className="wrap-break-word">
            <span className="font-semibold text-steel">Tambah:</span>{" "}
            <span className="font-semibold">{parts.join(", ")}</span>
          </p>
          <p className="wrap-break-word tabular-nums">
            {formatDate(event.tanggal)} · HM {formatHm(event.hm)} ·{" "}
            {event.problem ?? "Pekerjaan kosong"}
          </p>
          {event.mechanicName && (
            <p className="wrap-break-word text-muted">Mekanik: {event.mechanicName}</p>
          )}
          {event.note && <p className="wrap-break-word text-muted">{event.note}</p>}
        </div>
      ))}
    </div>
  );
}

function GroupCard({
  group: g,
  selected,
  onChange,
  busy,
  partOptions,
  onResolve,
}: {
  group: ReconcileGroup;
  selected: boolean;
  onChange: (checked: boolean) => void;
  busy: boolean;
  partOptions: string[];
  onResolve: (decision: ActivityDecision) => void;
}) {
  const Identity = canSelect(g) ? "label" : "div";
  return (
    <article
      className={`min-w-0 space-y-1 px-2 py-1.5 sm:px-2.5 ${selected ? "bg-soft/60" : "bg-card"}`}
    >
      <div className="grid min-w-0 grid-cols-1 items-start gap-1 min-[480px]:grid-cols-[minmax(0,1fr)_auto]">
        <Identity
          className={`flex min-w-0 items-center gap-1.5 ${canSelect(g) ? "min-h-9 cursor-pointer md:min-h-8" : ""}`}
        >
          {canSelect(g) && (
            <Checkbox
              checked={selected}
              disabled={busy}
              onChange={(e) => onChange(e.target.checked)}
              aria-label={`Pilih ${g.cn} ${g.tanggal}`}
            />
          )}
          <span className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
            <span className="min-w-0 wrap-anywhere text-sm font-semibold">
              {g.cn || "CN kosong"}
            </span>
            <span className="min-w-0 wrap-anywhere text-xs tabular-nums text-muted">
              {formatDate(g.tanggal)}
            </span>
          </span>
        </Identity>
        <div className="flex min-w-0 flex-wrap items-center gap-1 min-[480px]:justify-end">
          <Badge tone={activityTone[g.activityKind]}>{activityLabel[g.activityKind]}</Badge>
          <Badge tone={tone[g.status]}>{statusLabel[g.status]}</Badge>
        </div>
      </div>
      {g.historicalParts.length > 0 && (
        <p className="wrap-break-word text-xs">
          <span className="font-semibold">Part Historical:</span> {g.historicalParts.join(", ")}
        </p>
      )}
      {(g.historicalParts.length > 0 || g.current.some((e) => e.komponen)) && (
        <p className="wrap-break-word text-xs text-muted">
          <span className="font-semibold">Part aplikasi:</span>{" "}
          {Array.from(new Set(g.current.flatMap((e) => (e.komponen ? [e.komponen] : [])))).join(
            ", ",
          ) || "Belum tercatat"}
        </p>
      )}
      {g.decision && <p className="text-xs text-muted">Klasifikasi dikonfirmasi manual.</p>}
      {g.unresolvedActivities.length > 0 && (
        <ActivityCorrection
          key={g.key + JSON.stringify(g.decision ?? null)}
          group={g}
          partOptions={partOptions}
          busy={busy}
          onResolve={onResolve}
        />
      )}
      {g.changes.length > 0 && <ChangeSummary changes={g.changes} />}
      {g.warnings.length > 0 && (
        <ul className="min-w-0 space-y-0.5 text-xs leading-normal text-muted">
          {g.warnings.map((w) => (
            <li key={w} className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-1">
              <span aria-hidden="true">•</span>
              <span className="min-w-0 wrap-anywhere">{w}</span>
            </li>
          ))}
        </ul>
      )}
      <details className="group min-w-0">
        <summary className="flex min-h-9 list-none cursor-pointer items-center justify-between gap-2 text-xs text-steel md:min-h-8 [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 wrap-anywhere">
            {g.source.length
              ? g.source.map((r) => `${r.sheet}:${r.row}`).join(" · ")
              : "Tanpa sumber Historical"}
            <span className="font-semibold">
              {" "}
              · Rincian ({g.source.length}/{g.current.length})
            </span>
          </span>
          <ChevronDown
            className="size-4 shrink-0 transition-transform group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <div className="grid min-w-0 gap-2 border-t border-line pt-1.5 sm:grid-cols-2">
          <div className="min-w-0 space-y-1">
            <p className="text-xs font-semibold">Historical</p>
            {g.source.map((r, i) => (
              <div
                key={i}
                className="wrap-break-word border-b border-line pb-1 text-xs last:border-b-0"
              >
                <p className="text-muted">
                  {r.sheet} · baris {r.row}
                </p>
                <p>
                  HM {formatHm(r.hm)} · {r.problem || "Pekerjaan kosong"}
                </p>
                <p>{r.activity || "Aktivitas kosong"}</p>
                <p className="text-muted">{r.mechanic || "Mekanik kosong"}</p>
              </div>
            ))}
            {!g.source.length && <p className="text-xs text-muted">Tidak ada data sumber.</p>}
          </div>
          <div className="min-w-0 space-y-1">
            <p className="text-xs font-semibold">Aplikasi</p>
            {g.current.map((e) => (
              <div key={e.id} className="border-b border-line pb-1 last:border-b-0">
                <EventValues event={e} />
                <p className="text-xs text-muted">ID catatan: {e.id}</p>
                {g.status === "review" && (
                  <Link
                    to="/input"
                    search={{ edit: e.id }}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex min-h-8 items-center text-xs font-semibold text-steel hover:underline"
                  >
                    Buka koreksi catatan (tab baru)
                  </Link>
                )}
              </div>
            ))}
            {!g.current.length && <p className="text-xs text-muted">Belum tercatat.</p>}
          </div>
        </div>
      </details>
    </article>
  );
}

export function HistoricalReconciliation({ today }: { today: string }) {
  const isAdmin = useIsAdmin(),
    site = useSiteKode(),
    siteName = useSiteName(),
    router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const running = useRef(false);
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<{ name: string; rows: HistoricalRow[] } | null>(null);
  const [from, setFrom] = useState(""),
    [to, setTo] = useState("");
  const [preview, setPreview] = useState<{
    groups: ReconcileGroup[];
    signature: string;
    partOptions: string[];
  } | null>(null);
  const [decisions, setDecisions] = useState<ActivityDecision[]>([]);
  const [activityFilter, setActivityFilter] = useState<ActivityKind | "all">("all");
  const [selection, setSelection] = useState<string[]>([]);
  const [filter, setFilter] = useState("issues"),
    [search, setSearch] = useState(""),
    [page, setPage] = useState(0);
  const [busy, setBusy] = useState<"read" | "preview" | "apply" | null>(null);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false),
    [reason, setReason] = useState("");
  const [confirmedSite, setConfirmedSite] = useState(false);
  const [showSource, setShowSource] = useState(false);
  const [result, setResult] = useState("");
  const invalidate = () => {
    setPreview(null);
    setSelection([]);
    setConfirm(false);
    setReason("");
    setConfirmedSite(false);
    setPage(0);
    setShowSource(false);
    setError("");
    setResult("");
  };
  const close = () => {
    setOpen(false);
    invalidate();
    setFile(null);
    setDecisions([]);
    setActivityFilter("all");
    setFrom("");
    setTo("");
  };
  const counts = useMemo(
    () =>
      Object.fromEntries(
        statuses.map((s) => [s, preview?.groups.filter((g) => g.status === s).length ?? 0]),
      ),
    [preview],
  );
  const hasProposals = counts.update + counts.insert > 0;
  const filtered = useMemo(
    () =>
      (preview?.groups ?? []).filter((g) => {
        if (activityFilter !== "all" && g.activityKind !== activityFilter) return false;
        if (filter === "selected" && !selection.includes(g.key)) return false;
        if (filter === "issues" && g.status === "match") return false;
        if (statuses.includes(filter as ReconcileStatus) && g.status !== filter) return false;
        const q = search.trim().toUpperCase();
        return (
          !q ||
          [
            g.cn,
            g.tanggal,
            ...g.source.map((r) => r.problem + " " + r.activity),
            ...g.warnings,
            ...g.historicalParts,
            ...g.current.map((e) => e.komponen ?? "Catat HM"),
          ].some((v) => v.toUpperCase().includes(q))
        );
      }),
    [preview, filter, search, selection, activityFilter],
  );
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE)),
    pageIndex = Math.min(page, pages - 1);
  const visible = filtered.slice(pageIndex * PAGE, (pageIndex + 1) * PAGE),
    selectable = visible.filter(canSelect);
  const chosen = preview?.groups.filter((g) => selection.includes(g.key)) ?? [];
  const changes = chosen.flatMap((g) => g.changes),
    added = changes.filter((c) => !c.before).length;
  const sourceEditor = !preview || showSource;
  const changeFilter = (value: string) => {
    setFilter(value);
    setPage(0);
    bodyRef.current?.scrollTo({ top: 0 });
  };
  function toggle(keys: string[], checked: boolean) {
    setSelection((old) =>
      checked ? [...new Set([...old, ...keys])] : old.filter((k) => !keys.includes(k)),
    );
  }
  async function readFile(input: File) {
    if (running.current) return;
    running.current = true;
    setBusy("read");
    invalidate();
    setFile(null);
    setDecisions([]);
    setActivityFilter("all");
    try {
      if (input.size > 15 * 1024 * 1024) throw new Error("Ukuran file maksimal 15 MB.");
      const XLSX = await import("xlsx"),
        book = XLSX.read(await input.arrayBuffer(), { cellDates: false });
      const rows = parseHistoricalBook(XLSX, book);
      const dates = rows
        .map((r) => r.tanggal)
        .filter((d) => d && d <= today)
        .sort();
      const earliest = dates[0],
        latest = dates.at(-1);
      if (!earliest || !latest) throw new Error("Tidak ada tanggal Historical yang valid.");
      const start = new Date(latest + "T00:00:00Z");
      start.setUTCDate(1);
      start.setUTCMonth(start.getUTCMonth() - 4);
      setFrom(
        start.toISOString().slice(0, 10) > earliest ? start.toISOString().slice(0, 10) : earliest,
      );
      setTo(latest);
      setFile({ name: input.name, rows });
    } catch (err) {
      setError(err instanceof Error ? err.message : "File tidak dapat dibaca.");
    } finally {
      running.current = false;
      setBusy(null);
    }
  }
  function payload(nextDecisions = decisions) {
    if (!file) return null;
    return { site, filename: file.name, rows: file.rows, from, to, decisions: nextDecisions };
  }
  async function check(nextDecisions = decisions, classification = false) {
    const data = payload(nextDecisions);
    if (!data || running.current) return;
    running.current = true;
    if (!classification) invalidate();
    else setError("");
    setBusy("preview");
    try {
      const res = await previewHistoricalReconciliation({ data });
      if (!res.ok) {
        setError(res.message);
        return;
      }
      setPreview(res);
      setDecisions(nextDecisions);
      if (classification) {
        // New preview means previous selections must be reviewed again.
        setSelection([]);
        setFilter("all");
        setActivityFilter("all");
        const key = nextDecisions.at(-1)?.key;
        setPage(Math.max(0, Math.floor(res.groups.findIndex((g) => g.key === key) / PAGE)));
        setSearch("");
      } else {
        setFilter("issues");
        setActivityFilter("all");
        setSearch("");
      }
    } catch (err) {
      setError(adminErrorMessage(err));
    } finally {
      running.current = false;
      setBusy(null);
    }
  }
  async function apply() {
    const data = payload();
    if (
      !data ||
      !preview ||
      !selection.length ||
      !confirmedSite ||
      reason.trim().length < 5 ||
      running.current
    )
      return;
    running.current = true;
    setError("");
    setBusy("apply");
    try {
      const res = await applyHistoricalReconciliation({
        data: { ...data, signature: preview.signature, selected: selection, reason },
      });
      if (!res.ok) {
        setError(res.message);
        setConfirm(false);
        return;
      }
      invalidate();
      setResult(
        `${res.groups} unit/tanggal diproses: ${res.updated} catatan diperbarui, ${res.added} ditambahkan. Jalankan pengecekan ulang untuk melihat sisa perbedaan.`,
      );
      await syncAfterMutation(router, "Rekonsiliasi berhasil disimpan.");
    } catch (err) {
      setError(adminErrorMessage(err));
      setConfirm(false);
    } finally {
      running.current = false;
      setBusy(null);
    }
  }
  if (!isAdmin) return null;
  const checkDisabled = !!busy || !file || !from || !to || from > to;
  const listMode = !!preview && !confirm && !sourceEditor;
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!running.current) {
          if (v) setOpen(true);
          else close();
        }
      }}
    >
      <Button type="button" variant="secondary" full onClick={() => setOpen(true)}>
        <FileCheck2 className="size-4" aria-hidden="true" /> Rekonsiliasi Historical
      </Button>
      <DialogContent className={listMode ? "sm:max-w-4xl" : "sm:max-w-lg"}>
        <DialogHeader>
          <DialogTitle>Rekonsiliasi Historical</DialogTitle>
          <DialogDescription>Site {siteName} · Riwayat aktivitas</DialogDescription>
        </DialogHeader>
        <DialogBody ref={bodyRef} className="space-y-1.5">
          <input
            ref={fileRef}
            className="sr-only"
            tabIndex={-1}
            type="file"
            accept=".xlsx,.xls"
            aria-label="File Historical"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void readFile(f);
            }}
          />
          {error && (
            <Alert tone="danger" title="Belum selesai">
              {error}
            </Alert>
          )}
          {result && (
            <Alert tone="success" title="Koreksi tersimpan">
              {result}
            </Alert>
          )}
          {sourceEditor && !confirm && (
            <div className="space-y-2" data-reconcile-source>
              <div
                className={
                  file
                    ? "grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2"
                    : "grid min-w-0 gap-1.5"
                }
              >
                {file && (
                  <div className="min-w-0 wrap-anywhere text-xs leading-normal">
                    <p className="font-semibold">{file.name}</p>
                    <p className="text-muted">{file.rows.length.toLocaleString("id-ID")} baris</p>
                  </div>
                )}
                <Button
                  type="button"
                  variant={file ? "secondary" : "primary"}
                  full={!file}
                  loading={busy === "read"}
                  loadingText="Membaca…"
                  disabled={!!busy}
                  onClick={() => fileRef.current?.click()}
                >
                  <Upload className="size-4" aria-hidden="true" />{" "}
                  {file ? "Ganti file" : "Pilih file Historical"}
                </Button>
                {!file && (
                  <p className="text-center text-xs text-muted">Format Excel .xlsx atau .xls</p>
                )}
              </div>
              {file && (
                <div className="grid min-w-0 grid-cols-1 gap-1.5 min-[360px]:grid-cols-2">
                  <DatePicker
                    label="Dari tanggal"
                    value={from}
                    max={to || today}
                    onChange={(v) => {
                      if (!busy && !confirm && v !== from) {
                        setFrom(v);
                        setDecisions([]);
                        invalidate();
                      }
                    }}
                  />
                  <DatePicker
                    label="Sampai tanggal"
                    value={to}
                    min={from}
                    max={today}
                    onChange={(v) => {
                      if (!busy && !confirm && v !== to) {
                        setTo(v);
                        setDecisions([]);
                        invalidate();
                      }
                    }}
                  />
                </div>
              )}
              {preview && selection.length > 0 && (
                <p className="text-xs text-muted">
                  Mengganti file, periode, atau mengecek ulang akan mengosongkan pilihan.
                </p>
              )}
            </div>
          )}
          {listMode && file && (
            <>
              <div
                className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-1.5 border-b border-line pb-1.5"
                data-reconcile-file
              >
                <div className="min-w-0 wrap-anywhere text-xs leading-normal">
                  <p className="font-semibold">{file.name}</p>
                  <p className="text-muted tabular-nums">
                    {formatDate(from)} – {formatDate(to)} ·{" "}
                    {file.rows.length.toLocaleString("id-ID")} baris
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  aria-label="Ubah file atau periode"
                  title="Ubah file atau periode"
                  disabled={!!busy}
                  onClick={() => setShowSource(true)}
                >
                  Ubah
                </Button>
              </div>
              <div
                aria-label="Ringkasan unit per tanggal"
                className="grid grid-cols-6 gap-1 sm:grid-cols-5"
              >
                {statuses.map((s, i) => (
                  <button
                    type="button"
                    key={s}
                    disabled={!!busy}
                    aria-pressed={filter === s}
                    onClick={() => {
                      setActivityFilter("all");
                      changeFilter(s);
                    }}
                    className={`grid min-h-10 min-w-0 grid-cols-1 content-center gap-0.5 rounded-lg border px-1.5 py-1 text-left text-xs leading-tight focus-visible:outline-2 focus-visible:outline-steel min-[480px]:grid-cols-[minmax(0,1fr)_auto] min-[480px]:items-center min-[480px]:gap-1 sm:col-span-1 sm:min-h-9 ${i < 3 ? "col-span-2" : "col-span-3"} ${filter === s ? "border-steel bg-soft text-steel" : "border-line bg-card text-ink"}`}
                  >
                    <span className="min-w-0 wrap-anywhere">{statusLabel[s]}</span>
                    <span className="font-semibold tabular-nums">
                      {counts[s].toLocaleString("id-ID")}
                    </span>
                  </button>
                ))}
              </div>
              <div className="grid min-w-0 grid-cols-3 gap-1" aria-label="Jenis aktivitas">
                {(["replace", "hm", "uncertain"] as const).map((kind) => {
                  const count = preview.groups.filter((g) => g.activityKind === kind).length;
                  return (
                    <Button
                      key={kind}
                      type="button"
                      size="sm"
                      variant="secondary"
                      full
                      disabled={!!busy}
                      aria-pressed={activityFilter === kind}
                      className={`h-auto min-h-9 flex-col gap-0 px-1 py-1 sm:flex-row sm:gap-1 ${activityFilter === kind ? "border-steel bg-soft text-steel" : ""}`}
                      onClick={() => {
                        setActivityFilter(activityFilter === kind ? "all" : kind);
                        setFilter("all");
                        setPage(0);
                      }}
                    >
                      <span className="min-w-0 wrap-anywhere text-xs">{activityLabel[kind]}</span>
                      <span className="tabular-nums">{count}</span>
                    </Button>
                  );
                })}
              </div>
              <div className="grid min-w-0 gap-1.5 md:grid-cols-2">
                <Input
                  aria-label="Cari CN atau aktivitas"
                  disabled={!!busy}
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(0);
                  }}
                  placeholder="Cari CN, tanggal, aktivitas"
                />
                <div
                  role="group"
                  aria-label="Cakupan hasil"
                  className={`grid min-w-0 gap-1 ${hasProposals ? "grid-cols-3" : "grid-cols-2"}`}
                >
                  {[
                    ["issues", "Perbedaan"],
                    ["all", "Semua data"],
                    ["selected", `Terpilih (${selection.length})`],
                  ]
                    .filter(([value]) => hasProposals || value !== "selected")
                    .map(([value, label]) => (
                      <Button
                        key={value}
                        type="button"
                        size="sm"
                        variant="secondary"
                        full
                        aria-pressed={filter === value}
                        className={filter === value ? "border-steel bg-soft text-steel" : ""}
                        disabled={!!busy}
                        onClick={() => {
                          setActivityFilter("all");
                          changeFilter(value);
                        }}
                      >
                        <span className="min-w-0 wrap-anywhere">{label}</span>
                      </Button>
                    ))}
                </div>
              </div>
              <div
                data-reconcile-toolbar
                className={`sticky top-0 z-10 grid min-w-0 items-center gap-1.5 border-b border-line bg-card py-1 ${hasProposals ? "grid-cols-1 md:grid-cols-[minmax(0,1fr)_auto]" : "grid-cols-1"}`}
              >
                {hasProposals && (
                  <div
                    data-reconcile-selection
                    className="grid min-w-0 grid-cols-3 items-stretch gap-1"
                  >
                    <label className="flex min-h-9 min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-line px-1.5 py-1 text-xs md:min-h-8">
                      <Checkbox
                        disabled={!!busy || !selectable.length}
                        checked={
                          selectable.length > 0 &&
                          selectable.every((g) => selection.includes(g.key))
                        }
                        onChange={(e) =>
                          toggle(
                            selectable.map((g) => g.key),
                            e.target.checked,
                          )
                        }
                      />{" "}
                      <span className="min-w-0 wrap-anywhere">Pilih halaman</span>
                    </label>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      full
                      className="px-1.5"
                      aria-label="Pilih semua hasil"
                      title="Pilih semua usulan pada hasil filter"
                      disabled={!!busy || !filtered.some(canSelect)}
                      onClick={() =>
                        toggle(
                          filtered.filter(canSelect).map((g) => g.key),
                          true,
                        )
                      }
                    >
                      <span className="min-w-0 wrap-anywhere">Pilih semua</span>
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      full
                      className="px-1.5"
                      disabled={!!busy || !selection.length}
                      onClick={() => setSelection([])}
                    >
                      <span className="min-w-0 wrap-anywhere">Kosongkan</span>
                    </Button>
                  </div>
                )}
                <nav
                  aria-label="Halaman rekonsiliasi"
                  data-reconcile-pagination
                  className={`grid min-w-0 grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-1 text-xs tabular-nums text-muted ${hasProposals ? "md:grid-cols-[auto_auto_auto] md:justify-end" : ""}`}
                >
                  <span className="min-w-0 wrap-anywhere" aria-live="polite">
                    {filtered.length ? pageIndex * PAGE + 1 : 0}–
                    {Math.min((pageIndex + 1) * PAGE, filtered.length)} dari{" "}
                    {filtered.length.toLocaleString("id-ID")}
                  </span>
                  <Button
                    type="button"
                    variant="secondary"
                    size="iconSm"
                    aria-label="Halaman sebelumnya"
                    disabled={!!busy || pageIndex === 0}
                    onClick={() => {
                      setPage(pageIndex - 1);
                      bodyRef.current?.scrollTo({ top: 0 });
                    }}
                  >
                    <ChevronLeft className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="iconSm"
                    aria-label="Halaman berikutnya"
                    disabled={!!busy || pageIndex + 1 >= pages}
                    onClick={() => {
                      setPage(pageIndex + 1);
                      bodyRef.current?.scrollTo({ top: 0 });
                    }}
                  >
                    <ChevronRight className="size-4" />
                  </Button>
                </nav>
              </div>
              <div className="divide-y divide-line rounded-xl border border-line">
                {visible.map((g) => (
                  <GroupCard
                    key={g.key}
                    group={g}
                    selected={selection.includes(g.key)}
                    onChange={(v) => toggle([g.key], v)}
                    busy={!!busy}
                    partOptions={preview.partOptions}
                    onResolve={(decision) =>
                      void check(
                        [...decisions.filter((d) => d.key !== decision.key), decision],
                        true,
                      )
                    }
                  />
                ))}
                {!visible.length && (
                  <p className="p-2.5 text-center text-sm text-muted">
                    Tidak ada data untuk filter ini.
                  </p>
                )}
              </div>
              <p className="text-xs text-muted">
                Hitungan per unit/tanggal. Part lama dan catatan HM tidak dihapus.
              </p>
            </>
          )}
          {confirm && preview && (
            <div className="space-y-2">
              <div className="rounded-xl border border-line bg-soft/40 px-2.5 py-2">
                <p className="text-sm font-semibold">{selection.length} unit/tanggal terpilih</p>
                <p className="mt-0.5 text-xs tabular-nums">
                  {changes.length - added} catatan diperbarui · {added} ditambahkan
                </p>
                <p className="mt-1 text-xs text-muted">
                  Tambahan: {changes.filter((c) => !c.before && c.after.komponen).length} part ·{" "}
                  {changes.filter((c) => !c.before && !c.after.komponen).length} Catat HM. Semua
                  perubahan dicatat di audit log. Mekanik baru tetap perlu verifikasi; bukti PS
                  tidak diubah.
                </p>
                <p className="mt-1 wrap-break-word text-xs text-muted">
                  {file?.name} · {formatDate(from)} – {formatDate(to)}
                </p>
              </div>
              <label className="flex min-h-10 items-center gap-2 text-xs">
                <Checkbox
                  checked={confirmedSite}
                  disabled={!!busy}
                  onChange={(e) => setConfirmedSite(e.target.checked)}
                />
                Saya memastikan file Historical ini berasal dari {siteName}.
              </label>
              <div className="space-y-1">
                <label className="block text-xs font-semibold" htmlFor="reconcile-reason">
                  Alasan koreksi
                </label>
                <Textarea
                  id="reconcile-reason"
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  disabled={!!busy}
                  placeholder="Contoh: Sinkronisasi Historical Desember 2026"
                />
              </div>
            </div>
          )}
        </DialogBody>
        {confirm ? (
          <DialogFooter className="px-2.5 py-1.5">
            <Button
              type="button"
              variant="secondary"
              disabled={!!busy}
              onClick={() => setConfirm(false)}
            >
              Kembali
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={!!busy || !selection.length || !confirmedSite || reason.trim().length < 5}
              loading={busy === "apply"}
              onClick={() => void apply()}
            >
              Simpan koreksi
            </Button>
          </DialogFooter>
        ) : sourceEditor && file ? (
          <DialogFooter className="px-2.5 py-1.5">
            {preview && (
              <Button
                type="button"
                variant="secondary"
                disabled={!!busy}
                onClick={() => setShowSource(false)}
              >
                Kembali ke hasil
              </Button>
            )}
            <Button
              type="button"
              variant="primary"
              disabled={checkDisabled}
              loading={busy === "preview"}
              loadingText="Membandingkan…"
              onClick={() => void check()}
            >
              Cek kesesuaian data
            </Button>
          </DialogFooter>
        ) : listMode && hasProposals ? (
          <DialogFooter className="px-2.5 py-1.5">
            <Button
              type="button"
              variant="primary"
              disabled={!!busy || !selection.length}
              onClick={() => setConfirm(true)}
            >
              Tinjau {selection.length} terpilih
            </Button>
          </DialogFooter>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
