import { isRealIsoDate, type EventRec } from "@/lib/engine";

export const REPEAT_WINDOW_DAYS = 30;
export type WorkClassification = "breakdown" | "scheduled" | "unknown" | "ignored";

// Match explicit work labels, not substrings such as "PS 2000 - BACKLOG".
// Unknown wording is not evidence of an unscheduled breakdown.
const BREAKDOWN = new Set([
  "AC PANAS", "AC TIDAK DINGIN", "AC KURANG DINGIN", "AC TIDAK BERFUNGSI",
  "AC BOCOR", "AC BUNYI", "BOCOR", "BUNYI", "BUS", "BREAKDOWN", "BREAKDOWN UNSCHEDULE",
  "BREAKDOWN UNSCHEDULED", "UNSCHEDULED BREAKDOWN", "UNSCHEDULE BREAKDOWN", "KERUSAKAN AC",
]);
const SCHEDULED = new Set(["SCHEDULE", "SCH OVH", "SCHEDULE SERVICE", "SERVICE RUTIN", "PREVENTIVE SERVICE"]);
export function classifyWork(event: Pick<EventRec, "jenis" | "problem">): WorkClassification {
  if (event.jenis !== "GANTI KOMPONEN") return "ignored";
  const label = (event.problem ?? "").trim().toUpperCase().replace(/\s+/g, " ");
  if (BREAKDOWN.has(label)) return "breakdown";
  if (SCHEDULED.has(label) || /^(PS\s*[1-4]|PS\s*(250|500|1000|2000))(?:\s*[-–].*)?$/.test(label)) return "scheduled";
  // GOH, MID LIFE, TEMUAN PI and custom labels need confirmation in Catat.
  return "unknown";
}

export function windowStart(end: string): string {
  if (!isRealIsoDate(end)) return "";
  const d = new Date(end + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() - (REPEAT_WINDOW_DAYS - 1));
  return d.toISOString().slice(0, 10);
}

export type BreakdownEvidence = { id: number; date: string; hm: number | null; component: string; work: string };
export type BreakdownDay = { date: string; evidence: BreakdownEvidence[] };
export type RepeatOccurrence = { cn: string; anchor: string; days: BreakdownDay[]; repeatedComponents: string[] };
export type PicaCase = {
  id: number; cn: string; anchor: string; evidence: BreakdownEvidence[];
  state: "open" | "done" | "cancelled"; rootCause: string; action: string; pic: string;
  targetDate: string | null; verification: string; reason: string; revision: number;
  closedDate: string | null; updatedAt: string;
};

export function breakdownEvidence(events: readonly EventRec[], today: string): Map<string, BreakdownDay[]> {
  const units = new Map<string, Map<string, BreakdownEvidence[]>>();
  const seen = new Set<number>();
  for (const e of events) {
    if (!isRealIsoDate(e.tanggal) || e.tanggal > today || classifyWork(e) !== "breakdown" || seen.has(e.id)) continue;
    seen.add(e.id);
    let dates = units.get(e.cn);
    if (!dates) units.set(e.cn, dates = new Map());
    let rows = dates.get(e.tanggal);
    if (!rows) dates.set(e.tanggal, rows = []);
    rows.push({ id: e.id, date: e.tanggal, hm: e.hm, component: e.komponen?.trim() ?? "", work: e.problem?.trim() ?? "" });
  }
  return new Map([...units].map(([cn, dates]) => [cn, [...dates].sort(([a], [b]) => a.localeCompare(b))
    .map(([date, evidence]) => ({ date, evidence: evidence.sort((a,b) => a.id-b.id) }))]));
}
export function repeatedComponents(days: readonly BreakdownDay[]): string[] {
  const counts = new Map<string, {label:string; count:number}>();
  for (const day of days) {
    const components = new Map(day.evidence.filter(e=>e.component).map(e=>[e.component.toUpperCase(),e.component]));
    for (const [key,label] of components) {
      const prev = counts.get(key);
      counts.set(key, {label:prev?.label ?? label,count:(prev?.count ?? 0)+1});
    }
  }
  return [...counts.values()].filter(c=>c.count>=2).map(c=>c.label).sort();
}
const occurrence = (cn:string, days:BreakdownDay[]):RepeatOccurrence => ({
  cn, anchor:days[days.length-1].date, days, repeatedComponents:repeatedComponents(days),
});

/** One row per unit; count distinct calendar days in the current inclusive 30-day window. */
export function currentRepeats(events: readonly EventRec[], today: string): RepeatOccurrence[] {
  const start = windowStart(today);
  if (!start) return [];
  return [...breakdownEvidence(events, today)].flatMap(([cn, all]) => {
    const days = all.filter(d=>d.date >= start);
    return days.length>=2 ? [occurrence(cn,days)] : [];
  }).sort((a,b)=>b.days.length-a.days.length || b.anchor.localeCompare(a.anchor) || a.cn.localeCompare(b.cn));
}

/** Historical repeat candidates keyed by the last breakdown day of each rolling 30-day window. */
export function repeatHistory(events: readonly EventRec[], today: string): RepeatOccurrence[] {
  const all: RepeatOccurrence[] = [];
  for (const [cn, dates] of breakdownEvidence(events, today)) {
    let start = 0;
    for (let end=0;end<dates.length;end++) {
      while(dates[start].date < windowStart(dates[end].date)) start++;
      if(end-start>=1) all.push(occurrence(cn,dates.slice(start,end+1)));
    }
  }
  return all.sort((a,b)=>b.anchor.localeCompare(a.anchor)||a.cn.localeCompare(b.cn));
}
export const flattenEvidence = (repeat:RepeatOccurrence) => repeat.days.flatMap(d=>d.evidence);
export function evidenceSignature(rows:readonly BreakdownEvidence[]):string {
  // jsonb key order is not stable; canonical arrays avoid comparing serialization order.
  return JSON.stringify([...rows].sort((a,b)=>a.date.localeCompare(b.date)||a.id-b.id)
    .map(e=>[e.id,e.date,e.hm,e.component,e.work]));
}
export function evidenceChanged(record:PicaCase, latest:RepeatOccurrence|undefined):boolean {
  return !latest || evidenceSignature(record.evidence)!==evidenceSignature(flattenEvidence(latest));
}
export function unknownWork(events:readonly EventRec[],today:string,all=false):EventRec[] {
  const start=windowStart(today);
  return events.filter(e=>isRealIsoDate(e.tanggal)&&e.tanggal<=today&&(all||e.tanggal>=start)&&classifyWork(e)==="unknown")
    .sort((a,b)=>b.tanggal.localeCompare(a.tanggal)||b.id-a.id);
}
