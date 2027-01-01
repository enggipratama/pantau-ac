import type { ComponentRec, EventRec, ProblemRec, UnitRec } from "@/lib/engine";
import { excelDate } from "@/lib/excel";
import { clean, dateIssue, hmIssues } from "@/lib/import-plan";
import { parseWholeHm } from "@/lib/strict-numbers";
import { resolveWorkName } from "@/lib/work-name-alias";
import {
  normalizeMechanicName,
  splitMechanicNames,
  verifiedMechanicRawKeys,
} from "@/lib/mechanic-identity";

export type HistoricalRow = {
  sheet: string;
  row: number;
  cn: string;
  tanggal: string;
  hm: number | null;
  problem: string;
  activity: string;
  mechanic: string;
};
export type ProposedEvent = Pick<
  EventRec,
  "jenis" | "cn" | "tanggal" | "hm" | "komponen" | "problem" | "mechanicName" | "note"
>;
export type ReconcileChange = { before: EventRec | null; after: ProposedEvent };
export type ReconcileStatus = "update" | "insert" | "review" | "match" | "app-only";
export type ActivityKind = "replace" | "hm" | "uncertain" | "app-only";
export type ActivityDecision = { key: string; kind: "hm" | "replace"; parts: string[] };
export type ReconcileGroup = {
  key: string;
  cn: string;
  tanggal: string;
  status: ReconcileStatus;
  source: HistoricalRow[];
  current: EventRec[];
  changes: ReconcileChange[];
  warnings: string[];
  activityKind: ActivityKind;
  historicalParts: string[];
  detectedParts: string[];
  unresolvedActivities: string[];
  decision?: ActivityDecision;
};
export type ReconcileMasters = {
  units: Pick<UnitRec, "cn" | "status">[];
  components: Pick<ComponentRec, "nama" | "status">[];
  problems: Pick<ProblemRec, "nama">[];
  events: EventRec[];
  protectedIds: number[];
};

const norm = (s: string) => clean(s).toUpperCase();
const dayKey = (cn: string, date: string) => JSON.stringify([cn, date]);
const unique = <T>(items: T[]) => [...new Set(items)];
const bucket = <T>(items: T[], key: (item: T) => string) => {
  const m = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = m.get(k);
    if (list) list.push(item);
    else m.set(k, [item]);
  }
  return m;
};

/** The actual MACO monthly layout uses two header rows, then a table placeholder.
 * Reject unrelated workbooks; never interpret the POP or TEMPLATE sheets. */
export function parseHistoricalBook(
  XLSX: typeof import("xlsx"),
  book: import("xlsx").WorkBook,
): HistoricalRow[] {
  const rows: HistoricalRow[] = [];
  for (const sheet of book.SheetNames) {
    if (
      !/^(JAN|FEB|MAR|APR|MEI|MAY|JUN|JUL|AGS|AGU|AUG|SEP|SEPT|OKT|OCT|NOV|DES|DEC)\s+\d{2,4}(?:\s+.*)?$/i.test(
        sheet.trim(),
      )
    )
      continue;
    const cells = XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[sheet], {
      header: 1,
      raw: true,
      defval: null,
      blankrows: true,
    });
    const h = (r: number, c: number) => norm(String(cells[r]?.[c] ?? ""));
    if (
      h(0, 1) !== "DATE" ||
      h(0, 7) !== "UNIT CODE" ||
      h(0, 8) !== "HM" ||
      h(1, 10) !== "PROBLEM" ||
      h(1, 11) !== "ACTIVITY" ||
      h(0, 13) !== "MECHANIC"
    ) {
      throw new Error(`Format sheet "${sheet}" tidak sesuai dengan Historical MACO.`);
    }
    for (let i = 3; i < cells.length; i++) {
      const c = cells[i];
      const cn = norm(String(c[7] ?? "")),
        problem = clean(String(c[10] ?? "")),
        activity = String(c[11] ?? "").trim();
      // Blank template rows prefill the generic maintenance activity.
      // Retain incomplete real entries, but skip that placeholder.
      if (
        !cn &&
        !c[1] &&
        !problem &&
        !c[13] &&
        (!activity || norm(activity) === "MAINTENANCE COMPONENT AC")
      )
        continue;
      const hm = parseWholeHm(c[8], true);
      rows.push({
        sheet,
        row: i + 1,
        cn,
        tanggal: excelDate(c[1]) ?? "",
        hm: hm.kind === "valid" ? hm.value : null,
        problem,
        activity,
        mechanic: clean(String(c[13] ?? "")),
      });
    }
  }
  if (!rows.length) throw new Error("Tidak ada aktivitas pada sheet bulanan Historical MACO.");
  if (rows.length > 8000) throw new Error("Maksimal 8.000 baris Historical per file.");
  return rows;
}

/** Explicit, narrow aliases. No fuzzy matching, no thermistor→thermostat,
 * and no generic hose/filter inferred as a particular part. */
const partAliases = [
  [
    "R.D",
    "R.D.",
    "RD",
    "R.DRYER",
    "R. DRYER",
    "R.DRIER",
    "DRIER",
    "RECEIVER DRIER",
    "RECEIVER DRYER",
  ],
  ["V-BELT", "V BELT", "VBELT"],
  ["EXPANTION VALVE", "EXPANSION VALVE"],
  ["CONDENSOR", "CONDENSER"],
  ["COMPRESSOR ASSY", "COMPRESSOR ASSEMBLY", "COMPRESOR ASSY"],
  ["COMPRESSOR", "COMPRESOR"],
];
const partKey = (s: string) => {
  const n = norm(s);
  const alias = partAliases.find((g) => g.includes(n));
  return alias?.[0] ?? n;
};
// A replacement verb opens a list; another explicit activity closes it.
// Never turn an ambiguous component, narrative, or unknown activity into HM automatically.
const replacementVerb = /\b(REPLACE|CHANGE|GANTI|PENGGANTIAN|REPLACEMENT)\b/;
const replacementStart = /^(?:REPLACE|CHANGE|GANTI|PENGGANTIAN|REPLACEMENT)(?:\s*[:-]\s*|\s+)(.+)$/;
const nonReplacement =
  /^(?:MAINTENANCE|CHECK|CEK|INSPECT(?:ION)?|PERIODIC INSPECTION|PI|SERVICE|PS(?:\s+\d+)?|CLEAN(?:ING)?|REPAIR|FLUSH(?:ING|IING)?|VACU?UM|VACUM|RECHARGE|ADD OIL|ISI|TAMBAH|DRAIN|GROUND TEST|GROUN TEST|ADJUST)(?:\b|$)/;
export function classifyHistoricalActivity(
  source: HistoricalRow[],
  components: ReconcileMasters["components"],
) {
  const names: string[] = [],
    unknown: string[] = [];
  const addPart = (part: string) => {
    const exact = components.filter((c) => norm(c.nama) === norm(part));
    const found = exact.length
      ? exact
      : components.filter((c) => partKey(c.nama) === partKey(part));
    if (found.length === 1 && found[0].status === "Aktif") names.push(found[0].nama);
    else unknown.push(part);
  };
  for (const r of source) {
    const input = r.activity.trim().toUpperCase();
    if (!input) {
      unknown.push("Aktivitas kosong");
      continue;
    }
    let inReplacement = false;
    for (const raw of input.split(/[,;\n]+/)) {
      const part = norm(raw).replace(/\.$/, "");
      if (!part) continue;
      const explicit = part.match(replacementStart)?.[1];
      if (explicit) {
        inReplacement = true;
        addPart(explicit);
      } else if (replacementVerb.test(part)) {
        unknown.push(part);
        inReplacement = false;
      } else if (nonReplacement.test(part)) {
        inReplacement = false;
      } else if (inReplacement) {
        addPart(part);
      } else {
        unknown.push(part);
      }
    }
  }
  return { names: unique(names), unknown: unique(unknown) };
}
const eventFields = (e: EventRec): ProposedEvent => ({
  jenis: e.jenis,
  cn: e.cn,
  tanggal: e.tanggal,
  hm: e.hm,
  komponen: e.komponen,
  problem: e.problem,
  mechanicName: e.mechanicName ?? null,
  note: e.note ?? "",
});
const actionable = (g: ReconcileGroup) => g.status === "update" || g.status === "insert";
export function planHistorical(
  rows: HistoricalRow[],
  masters: ReconcileMasters,
  from: string,
  to: string,
  today: string,
  decisions: ActivityDecision[] = [],
): ReconcileGroup[] {
  if (dateIssue(from, today) || dateIssue(to, today) || from > to)
    throw new Error("Periode tidak valid.");
  const sourceByDay = bucket(rows, (r) => dayKey(norm(r.cn), r.tanggal));
  const sourceByUnit = bucket(rows, (r) => norm(r.cn));
  const byDay = bucket(masters.events, (e) => dayKey(norm(e.cn), e.tanggal));
  const byUnit = bucket(masters.events, (e) => norm(e.cn));
  const protectedIds = new Set(masters.protectedIds);
  const usedDays = new Set<string>();
  const groups: ReconcileGroup[] = [];
  const decisionMap = new Map(decisions.map((d) => [d.key, d]));
  if (decisionMap.size !== decisions.length) throw new Error("Klasifikasi duplikat.");
  const usedDecisions = new Set<string>();
  for (const [key, source] of sourceByDay) {
    const { tanggal } = source[0],
      cn = norm(source[0].cn);
    if (tanggal && (tanggal < from || tanggal > to)) continue;
    const current = byDay.get(key) ?? [];
    const g: ReconcileGroup = {
      key,
      cn,
      tanggal,
      status: "match",
      source,
      current,
      changes: [],
      warnings: [],
      activityKind: "uncertain",
      historicalParts: [],
      detectedParts: [],
      unresolvedActivities: [],
    };
    groups.push(g);
    if (current.length) usedDays.add(key);
    const review = (message: string) => {
      g.status = "review";
      g.warnings.push(message);
      g.changes = [];
    };
    const unit = masters.units.filter((u) => norm(u.cn) === cn);
    if (unit.length !== 1 || unit[0].status !== "Aktif") {
      review("Unit tidak ditemukan secara unik atau tidak aktif di master site.");
      continue;
    }
    g.cn = unit[0].cn;
    if (dateIssue(tanggal, today)) {
      review("Tanggal historical tidak valid.");
      continue;
    }
    const hms = unique(source.map((r) => r.hm));
    const hm = hms[0];
    if (hms.length !== 1 || hm == null || parseWholeHm(hm).kind !== "valid") {
      review("HM kosong, tidak valid, atau berbeda dalam hari yang sama.");
      continue;
    }
    const problems = unique(
      source.map(
        (r) =>
          resolveWorkName(
            r.problem,
            masters.problems.map((p) => p.nama),
          ).name,
      ),
    );
    const problem = problems[0];
    if (problems.length !== 1 || !problem) {
      review("Jenis pekerjaan tidak jelas atau tidak ditemukan secara unik di master.");
      continue;
    }
    const parts = classifyHistoricalActivity(source, masters.components);
    g.historicalParts = parts.names;
    g.detectedParts = parts.names;
    g.unresolvedActivities = parts.unknown;
    g.activityKind = parts.unknown.length ? "uncertain" : parts.names.length ? "replace" : "hm";
    const decision = decisionMap.get(key);
    if (decision) {
      usedDecisions.add(key);
      const selected = unique(decision.parts);
      const valid =
        selected.length === decision.parts.length &&
        selected.every(
          (name) =>
            masters.components.filter((c) => c.nama === name && c.status === "Aktif").length === 1,
        );
      if (
        !parts.unknown.length ||
        !valid ||
        (decision.kind === "hm" && (parts.names.length || selected.length)) ||
        (decision.kind === "replace" && !selected.length && !parts.names.length)
      ) {
        review("Pilihan klasifikasi tidak valid. Periksa Master Part dan aktivitas.");
        continue;
      }
      g.decision = decision;
      g.historicalParts = unique([...parts.names, ...selected]);
      g.activityKind = decision.kind;
    } else if (parts.unknown.length) {
      review("Konfirmasi aktivitas/part: " + parts.unknown.join(", "));
      continue;
    }
    const mechanic = splitMechanicNames(source.map((r) => r.mechanic).join(", ")).join(", ");
    const events = byUnit.get(cn) ?? [];
    if (!g.current.length) {
      const candidateDates = unique(events.filter((e) => e.hm === hm).map((e) => e.tanggal));
      if (candidateDates.length) {
        const otherSource = (sourceByUnit.get(cn) ?? []).filter(
          (r) => r.tanggal !== tanggal && r.hm === hm,
        );
        const date = candidateDates[0];
        const candidates = byDay.get(dayKey(cn, date)) ?? [];
        const near = Math.abs(Date.parse(date) - Date.parse(tanggal)) <= 7 * 86400000;
        const matchingProblem =
          candidates.some((e) => e.problem === problem) &&
          candidates.every((e) => e.hm === hm && (!e.problem || e.problem === problem));
        if (
          candidateDates.length !== 1 ||
          otherSource.length ||
          !near ||
          !matchingProblem ||
          sourceByDay.has(dayKey(cn, date))
        ) {
          review("Ada HM yang sama di tanggal lain; pencocokan tanggal tidak cukup pasti.");
          continue;
        }
        g.current = candidates;
        usedDays.add(dayKey(cn, date));
        g.warnings.push(
          "Kandidat koreksi tanggal: CN, HM dan pekerjaan sama; selisih maksimal 7 hari.",
        );
      }
    }
    const currentProblems = unique(g.current.map((e) => e.problem).filter(Boolean));
    if (currentProblems.length > 1) {
      review("Aplikasi mencatat beberapa jenis pekerjaan pada hari yang sama.");
      continue;
    }
    if (g.current.some((e) => e.cn !== g.cn)) {
      review("Kode unit aplikasi tidak persis sama dengan master.");
      continue;
    }
    const currentParts = unique(g.current.flatMap((e) => (e.komponen ? [e.komponen] : [])));
    const extra = currentParts.filter((p) => !g.historicalParts.includes(p));
    if (extra.length)
      g.warnings.push(
        "Part aplikasi tidak terkonfirmasi di Historical (dipertahankan): " + extra.join(", "),
      );
    // Keep existing verified mechanics and notes. Raw historical names are not
    // employee identities; only new events send names to the review queue.
    if (g.current.length && mechanic) {
      const historicalNames = splitMechanicNames(mechanic).map(normalizeMechanicName);
      const appNames = new Set(
        g.current.flatMap((e) => [
          ...splitMechanicNames(e.mechanicName).map(normalizeMechanicName),
          ...verifiedMechanicRawKeys(e.mechanics ?? []),
        ]),
      );
      if (historicalNames.some((name) => !appNames.has(name)))
        g.warnings.push(
          "Nama mekanik Historical belum terkonfirmasi di aplikasi; verifikasi manual, tidak ditimpa.",
        );
    }
    if (source.length > 1)
      g.warnings.push(`${source.length} baris sumber digabung untuk unit/tanggal yang sama.`);
    const anyWork = g.current.some((e) => e.problem);
    for (const e of g.current) {
      const after = {
        ...eventFields(e),
        tanggal,
        hm,
        problem: e.problem || !anyWork || e.jenis === "GANTI KOMPONEN" ? problem : e.problem,
      };
      if (e.tanggal !== after.tanggal || e.hm !== after.hm || e.problem !== after.problem)
        g.changes.push({ before: e, after });
    }
    const missingParts = g.historicalParts.filter((p) => !currentParts.includes(p));
    const insertParts = missingParts.length
      ? missingParts
      : !g.current.length && g.activityKind === "hm"
        ? [null]
        : [];
    if (
      insertParts.length &&
      (mechanic.length > 120 || insertParts.some((p) => p !== null && !mechanic))
    ) {
      review("Nama mekanik untuk aktivitas baru kosong atau melebihi 120 karakter.");
      continue;
    }
    for (const part of insertParts)
      g.changes.push({
        before: null,
        after: {
          cn: g.cn,
          tanggal,
          hm,
          problem,
          jenis: part ? "GANTI KOMPONEN" : "UPDATE HM",
          komponen: part,
          mechanicName: mechanic || null,
          note: unique(source.map((r) => r.activity).filter(Boolean))
            .join(" | ")
            .slice(0, 1000),
        },
      });
    if (g.changes.length) {
      if (g.current.some((e) => protectedIds.has(e.id))) {
        review(
          "Catatan terkait Planning Service, backlog, atau post-service. Gunakan koreksi terkait.",
        );
        continue;
      }
      if (
        g.current.some((e) => e.tanggal !== tanggal || e.hm !== hm) ||
        g.changes.some((c) => !c.before)
      ) {
        const issue = hmIssues(
          events,
          tanggal,
          hm,
          g.current.map((e) => e.id),
        );
        if (issue) {
          review(issue);
          continue;
        }
      }
      g.status = g.current.length ? "update" : "insert";
    } else if (g.warnings.some((w) => !w.includes("baris sumber digabung"))) g.status = "review";
  }
  if (usedDecisions.size !== decisions.length)
    throw new Error("Klasifikasi tidak lagi sesuai periode atau data. Cek ulang.");
  // A record can only be moved/edited by one selected action.
  const owners = bucket(
    groups.filter(actionable).flatMap((g) => g.current.map((e) => ({ g, id: e.id }))),
    (x) => String(x.id),
  );
  for (const owner of owners.values())
    if (owner.length > 1)
      for (const { g } of owner) {
        g.status = "review";
        g.changes = [];
        g.warnings.push("Catatan aplikasi memiliki lebih dari satu kandidat Historical.");
      }
  // Individual checks can pass against the original history while the aggregate
  // would introduce a falling meter or duplicate. Remove conflicting proposals
  // before showing "Pilih semua", then recheck any actual subset at commit.
  while (true) {
    const issues = selectionIssues(groups.filter(actionable), masters.events);
    if (!issues.size) break;
    for (const g of groups)
      if (issues.has(g.key)) {
        g.status = "review";
        g.changes = [];
        g.warnings.push("Konflik antar usulan: " + issues.get(g.key));
      }
  }
  for (const [key, current] of byDay) {
    if (
      usedDays.has(key) ||
      sourceByDay.has(key) ||
      current[0].tanggal < from ||
      current[0].tanggal > to
    )
      continue;
    groups.push({
      key,
      cn: current[0].cn,
      tanggal: current[0].tanggal,
      status: "app-only",
      current,
      source: [],
      changes: [],
      warnings: ["Hanya ada di aplikasi; tidak akan dihapus."],
      activityKind: "app-only",
      historicalParts: [],
      detectedParts: [],
      unresolvedActivities: [],
    });
  }
  return groups.sort(
    (a, b) =>
      a.tanggal.localeCompare(b.tanggal) || a.cn.localeCompare(b.cn) || a.key.localeCompare(b.key),
  );
}

/** Revalidate selected changes together, rather than allowing partial writes. */
export function validateSelection(
  groups: ReconcileGroup[],
  selected: string[],
  events: EventRec[],
): ReconcileGroup[] {
  const keys = new Set(selected);
  const chosen = groups.filter((g) => keys.has(g.key) && actionable(g));
  if (!keys.size || keys.size !== selected.length || chosen.length !== keys.size)
    throw new Error("Pilihan koreksi tidak valid. Tinjau kembali pratinjau.");
  const issues = selectionIssues(chosen, events);
  if (issues.size) {
    const g = chosen.find((g) => issues.has(g.key))!;
    throw new Error(g.cn + ": " + issues.get(g.key));
  }
  return chosen;
}
function selectionIssues(chosen: ReconcileGroup[], events: EventRec[]): Map<string, string> {
  const issues = new Map<string, string>();
  const changes = chosen.flatMap((g) => g.changes);
  const modified = new Set(changes.flatMap((c) => (c.before ? [c.before.id] : [])));
  const finalEvents = events
    .filter((e) => !modified.has(e.id))
    .concat(changes.map((c, i) => ({ ...c.after, id: c.before?.id ?? -(i + 1) })));
  const finalByUnit = bucket(finalEvents, (e) => e.cn);
  const finalKeys = bucket(finalEvents, (e) =>
    JSON.stringify([e.cn, e.tanggal, e.jenis, e.komponen ?? ""]),
  );
  for (const g of chosen) {
    const sameDay = (finalByUnit.get(g.cn) ?? []).filter((e) => e.tanggal === g.tanggal);
    for (const e of sameDay) {
      if (
        (finalKeys.get(JSON.stringify([e.cn, e.tanggal, e.jenis, e.komponen ?? ""])) ?? []).length >
        1
      )
        issues.set(g.key, "Koreksi menghasilkan duplikat.");
    }
    if (
      g.changes.some(
        (c) => !c.before || c.before.hm !== c.after.hm || c.before.tanggal !== c.after.tanggal,
      )
    ) {
      const issue = hmIssues(
        finalByUnit.get(g.cn) ?? [],
        g.tanggal,
        g.changes[0].after.hm!,
        sameDay.map((e) => e.id),
      );
      if (issue) issues.set(g.key, issue);
    }
  }
  return issues;
}
