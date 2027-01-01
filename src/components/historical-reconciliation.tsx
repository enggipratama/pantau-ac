import { useMemo, useRef, useState } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { FileCheck2, Upload, ChevronLeft, ChevronRight } from "lucide-react";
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
import { Picker } from "@/components/ui";
import { Textarea } from "@/components/ui/textarea";
import { DatePicker } from "@/components/date-picker";
import {
  parseHistoricalBook,
  type HistoricalRow,
  type ProposedEvent,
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

function EventValues({ event }: { event: ProposedEvent }) {
  return (
    <div className="min-w-0 break-words text-xs leading-relaxed">
      <p className="font-semibold text-ink">{event.komponen ?? "Catat HM"}</p>
      <p>
        {formatDate(event.tanggal)} · HM {formatHm(event.hm)}
      </p>
      <p>{event.problem ?? "Pekerjaan kosong"}</p>
      {event.mechanicName && <p className="text-muted">Mekanik: {event.mechanicName}</p>}
    </div>
  );
}

function GroupCard({
  group: g,
  selected,
  onChange,
  busy,
}: {
  group: ReconcileGroup;
  selected: boolean;
  onChange: (checked: boolean) => void;
  busy: boolean;
}) {
  return (
    <article className="min-w-0 rounded-xl border border-line bg-card p-2.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2">
          {canSelect(g) && (
            <Checkbox
              className="mt-0.5"
              checked={selected}
              disabled={busy}
              onChange={(e) => onChange(e.target.checked)}
              aria-label={`Pilih ${g.cn} ${g.tanggal}`}
            />
          )}
          <div className="min-w-0">
            <p className="break-all text-sm font-semibold">
              {g.cn || "CN kosong"}{" "}
              <span className="text-xs font-normal text-muted">· {formatDate(g.tanggal)}</span>
            </p>
            <p className="text-xs text-muted">
              {g.source.map((r) => `${r.sheet} baris ${r.row}`).join(" · ") ||
                "Tidak ada sumber Historical"}
            </p>
          </div>
        </div>
        <Badge tone={tone[g.status]}>{statusLabel[g.status]}</Badge>
      </div>
      {g.changes.length > 0 ? (
        <div className="mt-2 grid gap-1.5">
          <div className="grid grid-cols-2 gap-2 text-xs font-semibold text-muted">
            <span>Data aplikasi saat ini</span>
            <span>Usulan setelah koreksi</span>
          </div>
          {g.changes.map((c, i) => (
            <div
              key={i}
              className="grid grid-cols-2 gap-2 rounded-lg border border-line bg-soft/40 p-2"
            >
              <div>
                {c.before ? (
                  <EventValues event={c.before} />
                ) : (
                  <p className="text-xs text-muted">Belum ada</p>
                )}
              </div>
              <EventValues event={c.after} />
            </div>
          ))}
        </div>
      ) : null}
      {g.warnings.length > 0 && (
        <ul className="mt-2 space-y-0.5 text-xs leading-relaxed text-muted">
          {g.warnings.map((w) => (
            <li key={w}>• {w}</li>
          ))}
        </ul>
      )}
      <details className="mt-2 border-t border-line pt-1.5">
        <summary className="cursor-pointer text-xs font-semibold text-steel">
          Lihat Historical dan catatan aplikasi ({g.source.length} / {g.current.length})
        </summary>
        <div className="mt-2 grid min-w-0 gap-2 sm:grid-cols-2">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold">Historical</p>
            {g.source.map((r, i) => (
              <div key={i} className="break-words rounded-lg border border-line p-2 text-xs">
                <p>
                  HM {formatHm(r.hm)} · {r.problem || "Pekerjaan kosong"}
                </p>
                <p>{r.activity || "Aktivitas kosong"}</p>
                <p className="text-muted">{r.mechanic || "Mekanik kosong"}</p>
              </div>
            ))}
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-semibold">Aplikasi</p>
            {g.current.map((e) => (
              <div key={e.id} className="rounded-lg border border-line p-2">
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
  const running = useRef(false);
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<{ name: string; rows: HistoricalRow[] } | null>(null);
  const [from, setFrom] = useState(""),
    [to, setTo] = useState("");
  const [preview, setPreview] = useState<{ groups: ReconcileGroup[]; signature: string } | null>(
    null,
  );
  const [selection, setSelection] = useState<string[]>([]);
  const [filter, setFilter] = useState("issues"),
    [search, setSearch] = useState(""),
    [page, setPage] = useState(0);
  const [busy, setBusy] = useState<"read" | "preview" | "apply" | null>(null);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false),
    [reason, setReason] = useState("");
  const [confirmedSite, setConfirmedSite] = useState(false);
  const [result, setResult] = useState("");
  const invalidate = () => {
    setPreview(null);
    setSelection([]);
    setConfirm(false);
    setReason("");
    setConfirmedSite(false);
    setPage(0);
    setError("");
    setResult("");
  };
  const close = () => {
    setOpen(false);
    invalidate();
    setFile(null);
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
  const filtered = useMemo(
    () =>
      (preview?.groups ?? []).filter((g) => {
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
          ].some((v) => v.toUpperCase().includes(q))
        );
      }),
    [preview, filter, search, selection],
  );
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE)),
    pageIndex = Math.min(page, pages - 1);
  const visible = filtered.slice(pageIndex * PAGE, (pageIndex + 1) * PAGE),
    selectable = visible.filter(canSelect);
  const chosen = preview?.groups.filter((g) => selection.includes(g.key)) ?? [];
  const changes = chosen.flatMap((g) => g.changes),
    added = changes.filter((c) => !c.before).length;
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
  function payload() {
    if (!file) return null;
    return { site, filename: file.name, rows: file.rows, from, to };
  }
  async function check() {
    const data = payload();
    if (!data || running.current) return;
    running.current = true;
    invalidate();
    setBusy("preview");
    try {
      const res = await previewHistoricalReconciliation({ data });
      if (!res.ok) {
        setError(res.message);
        return;
      }
      setPreview(res);
      setFilter("issues");
      setSearch("");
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
      <DialogContent className="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Rekonsiliasi Historical</DialogTitle>
          <DialogDescription>
            Bandingkan riwayat Excel dengan data aplikasi di {siteName}.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3">
          <div className="space-y-2 rounded-xl border border-line p-2.5">
            <input
              ref={fileRef}
              className="sr-only"
              tabIndex={-1}
              type="file"
              accept=".xlsx,.xls"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) void readFile(f);
              }}
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                loading={busy === "read"}
                loadingText="Membaca…"
                disabled={!!busy || confirm}
                onClick={() => fileRef.current?.click()}
              >
                <Upload className="size-4" aria-hidden="true" />{" "}
                {file ? "Ganti Excel" : "Pilih Historical"}
              </Button>
              <span className="min-w-0 flex-1 break-all text-xs text-muted">
                {file
                  ? `${file.name} · ${file.rows.length.toLocaleString("id-ID")} baris`
                  : "Excel Historical bulanan MACO (.xlsx/.xls)"}
              </span>
            </div>
            {file && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <DatePicker
                    label="Dari tanggal"
                    value={from}
                    max={to || today}
                    onChange={(v) => {
                      if (!busy && !confirm) {
                        setFrom(v);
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
                      if (!busy && !confirm) {
                        setTo(v);
                        invalidate();
                      }
                    }}
                  />
                </div>
                <Button
                  type="button"
                  full
                  disabled={!!busy || confirm || !from || !to || from > to}
                  loading={busy === "preview"}
                  loadingText="Membandingkan…"
                  onClick={() => void check()}
                >
                  Cek kesesuaian data
                </Button>
              </>
            )}
          </div>
          {error && (
            <Alert tone="danger" title="Pengecekan belum selesai">
              {error}
            </Alert>
          )}
          {result && (
            <Alert tone="success" title="Koreksi tersimpan">
              {result}
            </Alert>
          )}
          {preview && (
            <>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                {statuses.map((s) => (
                  <button
                    type="button"
                    disabled={!!busy || confirm}
                    key={s}
                    onClick={() => {
                      setFilter(s);
                      setPage(0);
                    }}
                    aria-pressed={filter === s}
                    className={`min-w-0 rounded-xl border p-2 text-left focus-visible:outline-steel ${filter === s ? "border-steel bg-soft" : "border-line bg-card"}`}
                  >
                    <p className="text-lg font-semibold tabular-nums">{counts[s]}</p>
                    <p className="text-xs leading-tight text-muted">{statusLabel[s]}</p>
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted">
                Jumlah berdasarkan unit dan tanggal. Tidak ada yang terpilih otomatis; data aplikasi
                yang tidak ada di Excel tidak dihapus.
              </p>
              {confirm ? (
                <div className="space-y-2 rounded-xl border border-steel bg-soft/40 p-3">
                  <p className="text-sm font-semibold">
                    Simpan {selection.length} unit/tanggal di {siteName}?
                  </p>
                  <p className="text-xs text-muted">
                    {changes.length - added} catatan diperbarui dan {added} ditambahkan. Semua
                    perubahan dicatat di audit log. Nama mekanik baru tetap perlu verifikasi, dan
                    bukti PS tidak diubah.
                  </p>
                  <label className="flex items-start gap-2 text-xs">
                    <Checkbox
                      checked={confirmedSite}
                      disabled={!!busy}
                      onChange={(e) => setConfirmedSite(e.target.checked)}
                    />{" "}
                    Saya memastikan file Historical ini berasal dari {siteName}.
                  </label>
                  <label className="block text-xs font-semibold" htmlFor="reconcile-reason">
                    Alasan koreksi
                  </label>
                  <Textarea
                    id="reconcile-reason"
                    maxLength={500}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    disabled={!!busy}
                    placeholder="Contoh: Sinkronisasi dengan Historical Desember 2026"
                  />
                </div>
              ) : (
                <>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Input
                      aria-label="Cari CN atau aktivitas"
                      value={search}
                      onChange={(e) => {
                        setSearch(e.target.value);
                        setPage(0);
                      }}
                      placeholder="Cari CN, tanggal atau aktivitas"
                    />
                    <Picker
                      label="Status"
                      value={filter}
                      onChange={(v) => {
                        setFilter(v);
                        setPage(0);
                      }}
                      options={[
                        { value: "issues", label: "Semua perbedaan" },
                        { value: "all", label: "Semua data" },
                        { value: "selected", label: `Terpilih (${selection.length})` },
                        ...statuses.map((s) => ({ value: s, label: statusLabel[s] })),
                      ]}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2">
                    <label className="flex items-center gap-2 text-xs">
                      <Checkbox
                        disabled={!selectable.length}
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
                      Pilih koreksi halaman ini
                    </label>
                    <div className="flex flex-wrap items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={!preview.groups.some(canSelect)}
                        onClick={() =>
                          toggle(
                            preview.groups.filter(canSelect).map((g) => g.key),
                            true,
                          )
                        }
                      >
                        Pilih semua usulan
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={!selection.length}
                        onClick={() => setSelection([])}
                      >
                        Kosongkan pilihan
                      </Button>
                    </div>
                  </div>
                  <div className="space-y-2">
                    {visible.map((g) => (
                      <GroupCard
                        key={g.key}
                        group={g}
                        selected={selection.includes(g.key)}
                        onChange={(v) => toggle([g.key], v)}
                        busy={!!busy}
                      />
                    ))}
                    {!visible.length && (
                      <p className="rounded-xl border border-line p-4 text-center text-sm text-muted">
                        Tidak ada data untuk filter ini.
                      </p>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs text-muted">
                    <span>
                      {filtered.length} hasil · Halaman {pageIndex + 1}/{pages}
                    </span>
                    <div className="flex gap-1">
                      <Button
                        type="button"
                        variant="secondary"
                        size="iconSm"
                        aria-label="Halaman sebelumnya"
                        disabled={pageIndex === 0}
                        onClick={() => setPage(pageIndex - 1)}
                      >
                        <ChevronLeft className="size-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="iconSm"
                        aria-label="Halaman berikutnya"
                        disabled={pageIndex + 1 >= pages}
                        onClick={() => setPage(pageIndex + 1)}
                      >
                        <ChevronRight className="size-4" />
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </>
          )}
        </DialogBody>
        <DialogFooter className="px-2.5 py-2">
          <Button
            type="button"
            variant="secondary"
            disabled={!!busy}
            onClick={() => (confirm ? setConfirm(false) : close())}
          >
            {confirm ? "Kembali" : "Tutup"}
          </Button>
          {preview && (
            <Button
              type="button"
              variant="primary"
              disabled={
                !!busy ||
                !selection.length ||
                (confirm && (!confirmedSite || reason.trim().length < 5))
              }
              loading={busy === "apply"}
              onClick={() => (confirm ? void apply() : setConfirm(true))}
            >
              {confirm ? "Simpan koreksi" : `Tinjau ${selection.length} terpilih`}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
