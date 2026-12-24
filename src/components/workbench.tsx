import { Button } from "@/components/ui/button";
import { ChartColumn } from "lucide-react";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  CircleAlert,
  Clock3,
  ClipboardList,
  Gauge,
  ChevronRight,
  Search,
  Plus,
  Copy,
  Check,
  Truck,
  ArrowUpRight,
} from "lucide-react";
import { useAppContext, useIsAdmin, useSnapshot } from "@/lib/role";
import { formatDate, formatHm } from "@/lib/format";
import { compareRemainingHm, displaySisaHm, displaySisaEstimasiHm } from "@/lib/part-display";
import type { PartRow } from "@/lib/engine";
import { serviceWindow, serviceFlags } from "@/lib/work-plan";
import { Modal } from "@/components/ui";
import { useMediaQuery } from "@/lib/use-media";
import { HmEntry } from "./hm-entry";

const groups = [
  { label: "Semua prioritas", status: "", icon: ClipboardList },
  { label: "Lewat target", status: "OVERDUE", icon: CircleAlert },
  { label: "Segera siapkan", status: "URGENT PREPARE", icon: Clock3 },
  { label: "Perbarui HM", status: "CEK HM", icon: Gauge },
];
const rank = (p: PartRow) => groups.findIndex((g) => g.status === p.status);
const remaining = (v: number | null) =>
  v == null ? "Belum tersedia" : (v < 0 ? "Lewat " : "Sisa ") + formatHm(Math.abs(v)) + " HM";

export function Workbench({ analysis }: { analysis: () => void }) {
  const { site, parts, events, today, role } = useSnapshot();
  const admin = useIsAdmin();
  const user = useAppContext().user;
  const [group, setGroup] = useState(0);
  const [query, setQuery] = useState("");
  const [picked, pick] = useState<number>();
  const [limit, setLimit] = useState(10);
  const [report, showReport] = useState(false);
  const [copied, copy] = useState(false);
  const [manual, setManual] = useState(false);
  const wide = useMediaQuery("(min-width: 1160px)");
  const all = parts.filter((p) => p.aktif && rank(p) > 0);
  const rows = all
    .filter(
      (p) =>
        (!group || rank(p) === group) &&
        [p.cn, p.komponen, p.section].join(" ").toLowerCase().includes(query.toLowerCase().trim()),
    )
    .sort((a, b) => rank(a) - rank(b) || compareRemainingHm(a, b, today));
  const selected = rows.find((p) => p.id === picked) ?? rows[0];
  const flags = serviceFlags(parts, events, today);
  const summary = [
    site.nama + " · " + formatDate(today),
    ...groups
      .slice(1)
      .map((g, i) => g.label + " — " + all.filter((p) => rank(p) === i + 1).length + " part"),
    "",
    "Prioritas teratas",
    ...all
      .slice()
      .sort((a, b) => rank(a) - rank(b) || compareRemainingHm(a, b, today))
      .slice(0, 5)
      .map(
        (p) =>
          p.cn +
          " · " +
          p.komponen +
          " · " +
          groups[rank(p)].label +
          " · " +
          remaining(displaySisaHm(p, today)) +
          " per " +
          formatDate(p.tglDasar),
      ),
  ].join("\n");
  function details(p: PartRow) {
    const value = displaySisaHm(p, today),
      estimate = displaySisaEstimasiHm(p, today);
    const ps = serviceWindow(p.hmPlanNext, p.hmTerakhir ?? p.hmGanti);
    const g = groups[rank(p)];
    return (
      <div className="work-detail">
        <div className="work-between">
          <b>Detail unit</b>
          <Truck size={19} />
        </div>
        <h2>{p.cn}</h2>
        <p>
          {p.komponen} · {p.section || p.site}
        </p>
        <span className={"work-tag kind" + rank(p)}>
          <g.icon size={15} />
          {g.label}
        </span>
        <div className="work-reading">
          Umur aktual<strong>{p.aktual == null ? "—" : formatHm(p.aktual) + " HM"}</strong>
          {p.spoHm != null && p.spoHm > 0 && p.aktual != null && (
            <progress
              aria-label="Umur dibanding target"
              max={p.spoHm}
              value={Math.max(0, p.aktual)}
            />
          )}
          Target {p.spoHm ? formatHm(p.spoHm) + " HM" : "belum diisi"}
        </div>
        {[
          ["HM terakhir", p.hmTerakhir == null ? "—" : formatHm(p.hmTerakhir)],
          ["Tanggal acuan", formatDate(p.tglDasar)],
          ["Aktual", remaining(value)],
          ["Estimasi hari ini", estimate == null ? "—" : remaining(estimate)],
          ["Rencana ganti", p.tglPlan ? formatDate(p.tglPlan) : "—"],
        ].map(([a, b]) => (
          <div className="work-line" key={a}>
            {a}
            <b>{b}</b>
          </div>
        ))}
        <p className="work-note">
          {rank(p) === 3
            ? "Perbarui HM sebelum menetapkan jadwal ganti."
            : rank(p) === 1
              ? "Target tercapai. Periksa kondisi dan jadwalkan penggantian."
              : ps
                ? "Usulan PS " +
                  ps.tier +
                  " di " +
                  formatHm(ps.hm) +
                  " HM. Cocokkan dengan jadwal unit."
                : "Siapkan part dan cek jadwal terdekat."}
        </p>
        {admin && (
          <>
            <HmEntry key={p.cn} initial={p.cn} />
            <Link className="work-btn" to="/input" search={{ unit: p.cn, part: p.komponen }}>
              Catat penggantian
            </Link>
            <Link
              className="work-btn"
              to="/backlog"
              search={{ unit: p.cn, part: p.komponen, create: 1 }}
            >
              Tambah backlog
            </Link>
          </>
        )}
        <Link className="work-btn" to="/unit/$cn" params={{ cn: p.cn }}>
          Riwayat unit <ArrowUpRight size={16} />
        </Link>
      </div>
    );
  }
  return (
    <div className="work">
      <div className="work-between work-head">
        <div>
          <h1>Hari ini</h1>
          <p>
            {formatDate(today)} · {site.nama} ·{" "}
            {role === "viewer" ? "Lihat saja" : user.name || "Tim AC"}
          </p>
        </div>
        <div className="work-actions">
          <Button variant="secondary" onClick={analysis}><ChartColumn size={16}/>
            Statistik
          </Button>
          {admin && <HmEntry />}
        </div>
      </div>
      <div className="work-stats">
        {groups.map((g, i) => (
          <button
            key={g.label}
            aria-pressed={group === i}
            onClick={() => {
              setGroup(i);
              pick(undefined);
              setQuery("");
              setLimit(10);
            }}
          >
            <span className={"work-symbol kind" + i}>
              <g.icon size={19} />
            </span>
            <span>
              <strong>{i ? all.filter((p) => rank(p) === i).length : all.length}</strong>
              {g.label}
            </span>
          </button>
        ))}
      </div>
      <div className="work-grid">
        <section className="work-card">
          <div className="work-between work-tools">
            <h2>Prioritas kerja <span className="work-count">{rows.length}</span></h2>
            <label>
              <Search size={17} />
              <input
                type="search"
                value={query}
                aria-label="Cari prioritas"
                placeholder="Cari unit, part, atau bagian"
                onChange={(e) => {
                  setQuery(e.target.value);
                  pick(undefined);
                  setLimit(10);
                }}
              />
            </label>
          </div>
          <div className="work-row work-label">
            <span>Unit</span>
            <span>Part</span>
            <span>Sisa HM aktual</span>
            <span>Status</span>
          </div>
          {rows.slice(0, limit).map((p) => {
            const g = groups[rank(p)];
            return (
              <button
                key={p.id}
                className="work-row"
                aria-pressed={wide && selected?.id === p.id}
                onClick={() => pick(p.id)}
              >
                <span>
                  <b>{p.cn}</b>
                  <small>{p.section || p.site}</small>
                </span>
                <span>{p.komponen}</span>
                <span className={rank(p) === 1 ? "text-danger" : ""}>
                  {remaining(displaySisaHm(p, today))}
                  <small>{formatDate(p.tglDasar)}</small>
                </span>
                <span className={"work-tag kind" + rank(p)}>
                  <g.icon size={14} />
                  {g.label}
                </span>
                <ChevronRight size={16} />
              </button>
            );
          })}
          {!rows.length && (
            <p className="p-5">
              {query ? "Tidak ada hasil. Coba kata lain." : "Tidak ada part dalam prioritas ini."}
            </p>
          )}
          <div className="work-between work-tools">
            {rows.length > limit && (
              <button className="work-btn" onClick={() => setLimit(limit + 10)}>
                <Plus size={16} />
                10 berikutnya
              </button>
            )}
            <Link className="work-btn" to="/monitoring">
              Semua part <ArrowUpRight size={15} />
            </Link>
          </div>
        </section>
        {wide && selected && <aside className="work-card">{details(selected)}</aside>}
      </div>
      {!wide && selected && picked != null && (
        <Modal open title="Prioritas kerja" onClose={() => pick(undefined)}>
          {details(selected)}
        </Modal>
      )}
      <div className="work-between work-tools">
        <Link to="/tren" search={{view:"pareto"}} className="work-btn">
          Tinjau {flags.repeated.length} unit dengan indikasi BD berulang
        </Link>
        <button
          className="work-btn"
          onClick={() => {
            showReport(true);
            copy(false);
            setManual(false);
          }}
        >
          <Copy size={15} />
          Ringkasan WhatsApp
        </button>
      </div>
      <Modal open={report} title="Ringkasan site" onClose={() => showReport(false)}>
        <textarea
          id="site-report"
          aria-label="Ringkasan untuk disalin"
          className="w-full rounded-lg border border-line bg-card p-3"
          rows={11}
          readOnly
          value={summary}
          onFocus={(e) => e.target.select()}
        />
        <button
          className="work-btn primary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(summary);
              copy(true);
            } catch {
              setManual(true);
              document.querySelector<HTMLTextAreaElement>("#site-report")?.select();
            }
          }}
        >
          {copied ? (
            <>
              <Check size={16} />
              Tersalin
            </>
          ) : (
            "Salin teks"
          )}
        </button>
        {manual && <p role="status">Pilih teks lalu salin secara manual.</p>}
      </Modal>
    </div>
  );
}
