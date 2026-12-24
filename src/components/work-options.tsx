import { useEffect, useState } from "react";
import { useAppContext, useSnapshot } from "@/lib/role";
import { serviceFlags, forecastDays } from "@/lib/work-plan";
import { Link } from "@tanstack/react-router";
import type { PartRow, EventRec } from "@/lib/engine";
import { formatDate, formatHm } from "@/lib/format";

export function useChoice<T extends string>(
  name: string,
  initial: T,
  options: readonly T[],
): [T, (value: T) => void] {
  const key = "ac:" + useAppContext().user.email + ":" + name;
  const [state, set] = useState(initial);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(key) as T;
      set(options.includes(saved) ? saved : initial);
    } catch {
      set(initial);
    }
  }, [key, initial, options.join("|")]);
  return [
    state,
    (value) => {
      set(value);
      try {
        localStorage.setItem(key, value);
      } catch { /* Optional browser storage may be unavailable. */ }
    },
  ];
}
export function Schedule({ parts, today }: { parts: PartRow[]; today: string }) {
  const [range, set] = useState(30);
  const upcoming = parts
    .filter((p) => {
      const d = forecastDays(today, p.tglPlan);
      return d >= 0 && d < range;
    })
    .sort((a, b) => a.tglPlan!.localeCompare(b.tglPlan!));
  const calendar = new Map<string, PartRow[]>();
  upcoming.forEach((p) => calendar.set(p.tglPlan!, [...(calendar.get(p.tglPlan!) || []), p]));
  return (
    <details open className="work-card work-block">
      <summary>Kalender ganti · 30, 60, atau 90 hari</summary>
      <div className="work-actions">
        {[30, 60, 90].map((d) => (
          <button key={d} aria-pressed={range === d} className="work-btn" onClick={() => set(d)}>
            {d} hari
          </button>
        ))}
      </div>
      <p>
        {upcoming.length} part mulai hari ini · mengikuti filter unit dan part, di luar jadwal yang
        sudah lewat.
      </p>
      <div className="work-calendar">
        {[...calendar].map(([date, list]) => (
          <details key={date}>
            <summary>
              {formatDate(date)} · {list.length} part
            </summary>
            {list.map((p) => (
              <Link key={p.id} className="work-line" to="/unit/$cn" params={{ cn: p.cn }}>
                {p.cn} · {p.komponen}
              </Link>
            ))}
          </details>
        ))}
      </div>
    </details>
  );
}
export function Insights({ events, period }: { events: EventRec[]; period: string }) {
  const { parts, events: all, today, site } = useSnapshot();
  const flags = serviceFlags(parts, all, today);
  const [note, setNote] = useState("");
  const totals = new Map<string, number>();
  for (const e of events) {
    const name = e.komponen || "Tanpa nama";
    totals.set(name, (totals.get(name) || 0) + 1);
  }
  let running = 0;
  const rows = [...totals]
    .sort((a, b) => b[1] - a[1])
    .map(([name, n]) => {
      running += n;
      return [name, n, Math.round((100 * running) / events.length)] as const;
    });
  async function download() {
    try {
      const x = await import("xlsx");
      const book = x.utils.book_new();
      const add = (title: string, data: (string | number | null)[][]) =>
        x.utils.book_append_sheet(book, x.utils.aoa_to_sheet(data), title);
      add("KPI", [
        ["Site", site.nama],
        ["Periode", period],
        ["Penggantian", events.length],
        ["Unit", new Set(events.map((e) => e.cn)).size],
        ["Data seluruh site per", today],
        ["Indikasi BD berulang 30 hari", flags.repeated.length],
        ["Umur di bawah 80% SPO sepanjang riwayat", flags.early.length],
      ]);
      add("Pareto", [["Part", "Jumlah", "Kumulatif (%)"], ...rows.map((r) => [...r])]);
      add("BD 30 hari", [["CN", "Catatan indikasi BD"], ...flags.repeated]);
      add("Riwayat di bawah 80 persen", [
        ["Unit", "Part", "Tgl pasang", "Aktual HM", "Target HM"],
        ...flags.early.map((p) => [p.cn, p.komponen, p.tglGanti, p.lifetimeRiwayat, p.spoHm]),
      ]);
      x.writeFile(book, "KPI-" + site.kode + "-" + today + ".xlsx");
      setNote("");
    } catch {
      setNote("Unduhan gagal. Coba lagi.");
    }
  }
  return (
    <details open className="work-card work-block">
      <summary>Pareto dan KPI · {events.length} penggantian</summary>
      <div className="work-between">
        <p>
          {period} · {new Set(events.map((e) => e.cn)).size} unit
        </p>
        <button className="work-btn primary" onClick={download}>
          Unduh KPI Excel
        </button>
      </div>
      <p role="status">{note}</p>
      <p>Jumlah penggantian dan persentase kumulatif</p>
      {rows.map(([name, n, pct]) => (
        <div key={name} className="work-pareto">
          <span>{name}</span>
          <progress max={rows[0][1]} value={n} />
          <b>
            {n} · {pct}%
          </b>
        </div>
      ))}
      <h3>Pemeriksaan seluruh site · {formatDate(today)}</h3>
      <details>
        <summary>Indikasi BD berulang · {flags.repeated.length} unit</summary>
        <p>
          Minimal dua baris penggantian dengan catatan BUS, BD, breakdown, unscheduled atau AC panas
          dalam 30 hari. Beberapa part bisa berasal dari satu kejadian. Periksa riwayat unit.
        </p>
        {flags.repeated.map(([cn, n]) => (
          <Link className="work-line" key={cn} to="/unit/$cn" params={{ cn }}>
            {cn}
            <b>{n} baris</b>
          </Link>
        ))}
      </details>
      <details>
        <summary>Umur di bawah 80% target · {flags.early.length} part</summary>
        <p>Seluruh riwayat penggantian dengan target dan umur aktual yang diketahui.</p>
        {flags.early.map((p) => (
          <Link key={p.id} className="work-line" to="/unit/$cn" params={{ cn: p.cn }}>
            {p.cn} · {p.komponen}
            <b>
              {formatHm(p.lifetimeRiwayat!)} / {formatHm(p.spoHm!)} HM
            </b>
          </Link>
        ))}
      </details>
    </details>
  );
}
