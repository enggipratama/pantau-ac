import { Button } from "@/components/ui/button";
import { FileSpreadsheet } from "lucide-react";
import { useState, useEffect } from "react";
import { useRouter } from "@tanstack/react-router";
import { Gauge } from "lucide-react";
import { useAppContext, useSnapshot, useIsAdmin } from "@/lib/role";
import { importEvents, previewImportEvents } from "@/lib/api";
import { latestHmByUnit } from "@/lib/engine";
import { Modal, Picker } from "./ui";

export function HmEntry({ initial = "", batch = false }: { initial?: string; batch?: boolean }) {
  const admin = useIsAdmin(),
    { site } = useSnapshot(),
    user = useAppContext().user;
  const [open, setOpen] = useState(false);
  const key = JSON.stringify(["hm-draft", user.email, site.kode, initial, batch]);
  if (!admin) return null;
  return (
    <>
      <Button variant={batch?"secondary":"primary"} onClick={() => setOpen(true)}>
        {batch?<FileSpreadsheet size={17}/>:<Gauge size={17} />}
        {batch ? "Tempel dari Excel" : "Catat HM"}
      </Button>
      {open && (
        <Editor
          key={key}
          storage={key}
          initial={initial}
          batch={batch}
          close={() => setOpen(false)}
        />
      )}
    </>
  );
}
function Editor({
  initial,
  batch,
  storage,
  close,
}: {
  initial: string;
  batch: boolean;
  storage: string;
  close: () => void;
}) {
  const { units, events, today, site } = useSnapshot(),
    router = useRouter();
  const [text, set] = useState(""),
    [cn, select] = useState(initial),
    [date, setDate] = useState(today);
  const [busy, wait] = useState(false),
    [review, confirm] = useState(false),
    [notice, say] = useState(""),
    [offline, disconnect] = useState(!navigator.onLine);
  const [ready, load] = useState(false),
    [saved, remember] = useState(false);
  useEffect(() => {
    try {
      const d = JSON.parse(sessionStorage.getItem(storage) || "null");
      if (
        d &&
        typeof d.text === "string" &&
        typeof d.date === "string" &&
        typeof d.cn === "string"
      ) {
        set(d.text);
        select(d.cn);
        setDate(d.date);
      }
    } catch { /* Optional browser storage may be unavailable. */ }
    load(true);
    const sync = () => disconnect(!navigator.onLine);
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, [storage]);
  useEffect(() => {
    if (!ready) return;
    try {
      if (text) sessionStorage.setItem(storage, JSON.stringify({ cn, text, date }));
      else sessionStorage.removeItem(storage);
      remember(true);
    } catch {
      remember(false);
    }
  }, [ready, text, date, cn, storage]);
  const latest = latestHmByUnit(events),
    last = latest.get(cn);
  const raw = batch
    ? text
        .trim()
        .split(/\r?\n/)
        .map((line) => line.split("\t").map((s) => s.trim()))
    : [[cn, text]];
  const rows = raw.map(([unit, num]) => ({
    jenis: "UPDATE HM" as const,
    cn: unit.toUpperCase(),
    hm: Number(num),
    tanggal: date,
    komponen: null,
    problem: null,
  }));
  const invalid =
    !date ||
    date > today ||
    raw.some((r) => r.length !== 2 || !r[0] || !/^\d+$/.test(r[1])) ||
    new Set(rows.map((r) => r.cn)).size !== rows.length;
  function clear() {
    confirm(false);
    say("");
  }
  async function submit() {
    if (invalid || busy || offline) return;
    wait(true);
    const data = { site: site.kode, rows };
    try {
      if (!review) {
        const result = await previewImportEvents({ data });
        const n = result.groups[0].added;
        confirm(result.canImport);
        say(
          result.errors.slice(0, 4).join(" ") ||
            (n
              ? n + " catatan baru, " + (rows.length - n) + " identik. Periksa sebelum menyimpan."
              : "Semua baris sudah tercatat."),
        );
      } else {
        const result = await importEvents({ data });
        confirm(false);
        if (!result.ok) {
          say(result.message);
          return;
        }
        set("");
        say(result.added + " catatan tersimpan. " + result.skipped + " identik dilewati.");
        try {
          sessionStorage.removeItem(storage);
        } catch { /* Optional browser storage may be unavailable. */ }
        await router
          .invalidate()
          .catch(() => say("Tersimpan. Muat ulang untuk melihat perubahan."));
      }
    } catch {
      confirm(false);
      say("Belum ada konfirmasi. Periksa koneksi dan tinjau ulang sebelum mencoba lagi.");
    } finally {
      wait(false);
    }
  }
  return (
    <Modal
      open
      title={batch ? "Input HM massal" : "Catat HM"}
      onClose={() => {
        if (!busy) close();
      }}
    >
      <fieldset disabled={busy} className="work-form">
        <p>
          {site.nama} ·{" "}
          {offline
            ? "Offline. Simpan setelah tersambung."
            : text && saved
              ? "Draf tersimpan di tab ini."
              : "Gunakan angka HM tanpa pemisah ribuan."}
        </p>
        <label>
          Tanggal
          <input
            type="date"
            value={date}
            max={today}
            onChange={(e) => {
              setDate(e.target.value);
              clear();
            }}
          />
        </label>
        {!batch && (
          <Picker
            label="Unit"
            value={cn}
            placeholder="Pilih unit"
            options={units
              .filter((u) => u.status === "Aktif")
              .map((u) => ({ value: u.cn, label: u.cn }))}
            onChange={(v) => {
              select(v);
              set("");
              clear();
            }}
          />
        )}
        {batch ? (
          <label>
            Salin kolom CN dan HM tanpa judul
            <textarea
              rows={6}
              placeholder={"DT030-0219\t17220\nEX020-0076\t14780"}
              value={text}
              onChange={(e) => {
                set(e.target.value);
                clear();
              }}
            />
          </label>
        ) : (
          <label>
            HM unit
            <input
              inputMode="numeric"
              value={text}
              onChange={(e) => {
                set(e.target.value);
                clear();
              }}
              placeholder="Masukkan HM"
            />
          </label>
        )}
        {!batch && last?.hm != null && (
          <p>
            HM terakhir {last.hm.toLocaleString("id-ID")}
            {text && !invalid && date >= last.tanggal
              ? " · Selisih " + (Number(text) - last.hm).toLocaleString("id-ID") + " HM"
              : ""}
          </p>
        )}
        {text && invalid && (
          <p className="text-danger">
            Periksa tanggal, kode unit, angka bulat, dan CN ganda.
            {batch ? " Gunakan dua kolom dari Excel." : ""}
          </p>
        )}
        {batch && !invalid && (
          <div className="work-preview">
            {rows.map((r) => (
              <div className="work-line" key={r.cn}>
                <b>{r.cn}</b>
                {r.hm.toLocaleString("id-ID")} HM
              </div>
            ))}
          </div>
        )}
        <p role="status">{notice}</p>
        <Button variant="primary" loading={busy} disabled={invalid || offline} onClick={submit}>
          {busy ? "Memproses…" : review ? "Simpan HM" : "Periksa data"}
        </Button>
      </fieldset>
    </Modal>
  );
}
