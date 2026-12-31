/** A site's meter evidence is date-only. Never silently select a "correct"
 * reading from conflicting data or derive a physical lifetime from a suspect
 * trajectory. The original record remains available for review and correction. */
export type HmEvidence = { id: number; cn: string; tanggal: string; hm: number | null };
export type HmQualityCode = "conflict" | "drop" | "rate" | "invalid-hm" | "invalid-date";
export type HmQualityIssue = {
  code: HmQualityCode;
  label: string;
  date: string;
  fromDate: string | null;
  relatedIds: number[];
  eventIds: number[];
  detail: string;
};

export const HM_PER_DAY_LIMIT = 24;
const DAY_MS = 86400000;
const fmt = (n: number) => n.toLocaleString("id-ID", { maximumFractionDigits: 1 });

export function validHmDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (y < 1900 || y > 2999) return false;
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}
export const validHmReading = (hm: number | null): hm is number =>
  hm != null && Number.isSafeInteger(hm) && hm >= 0;
const dayGap = (a: string, b: string) => (Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / DAY_MS;

/** Same rates as Validasi Data: date-only short intervals have one calendar-day
 * uncertainty (adjacent dates allow 48 HM); once a window spans at least
 * seven days use 24 HM/day. The rolling nearest seven-day-or-longer window
 * catches individually plausible jumps that accumulate into impossible runs.
 * Conflicting dates break chronology rather than choosing one HM. */
export function scanHmQuality(events: readonly HmEvidence[], today?: string): Map<string, HmQualityIssue[]> {
  const result = new Map<string, HmQualityIssue[]>();
  const days = new Map<string, Map<string, HmEvidence[]>>();
  const add = (cn: string, issue: HmQualityIssue) => {
    const issues = result.get(cn) ?? [];
    issues.push(issue);
    result.set(cn, issues);
  };
  for (const e of events) {
    if (!validHmDate(e.tanggal)) {
      add(e.cn, { code: "invalid-date", label: "Tanggal tidak valid", date: e.tanggal, fromDate: null, eventIds: [e.id], relatedIds: [], detail: "Tanggal HM tidak valid." });
      continue;
    }
    // Future dates are an independent data-validation finding, not today's HM.
    if (today && e.tanggal > today) continue;
    if (e.hm == null) continue;
    if (!validHmReading(e.hm)) {
      add(e.cn, { code: "invalid-hm", label: "HM tidak valid", date: e.tanggal, fromDate: null, eventIds: [e.id], relatedIds: [], detail: "HM harus bilangan bulat, minimal 0 HM." });
      continue;
    }
    const dates = days.get(e.cn) ?? new Map<string, HmEvidence[]>();
    const rows = dates.get(e.tanggal) ?? [];
    rows.push(e);
    dates.set(e.tanggal, rows);
    days.set(e.cn, dates);
  }
  for (const [cn, dates] of days) {
    let previous: HmEvidence | undefined;
    let run: HmEvidence[] = [], anchorIdx = 0;
    for (const [date, records] of [...dates.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      const distinct = new Set(records.map(e => e.hm!));
      if (distinct.size > 1) {
        add(cn, { code: "conflict", label: "HM berbeda di tanggal sama", date, fromDate: null, eventIds: records.map(e => e.id), relatedIds: [], detail: [...distinct].sort((a,b) => a - b).map(n => fmt(n) + " HM").join(" / ") });
        previous = undefined;
        run = [];
        anchorIdx = 0;
        continue;
      }
      const current = records[0];
      const emitTransition = (from: HmEvidence, code: "drop" | "rate") => {
        const span = dayGap(from.tanggal, date), delta = current.hm! - from.hm!;
        add(cn, { code, label: code === "drop" ? "HM turun" : "Kenaikan HM tidak wajar", date, fromDate: from.tanggal, eventIds: records.map(e => e.id), relatedIds: [from.id], detail: fmt(from.hm!) + " HM → " + fmt(current.hm!) + " HM · " + fmt(span) + " hari" + (code === "rate" ? " · " + fmt(delta / span) + " HM/hari" : "") });
      };
      let rateMarked = false;
      if (previous) {
        const span = dayGap(previous.tanggal, date), delta = current.hm! - previous.hm!;
        if (delta < 0) {
          emitTransition(previous, "drop");
          run = [];
          anchorIdx = 0;
        } else if (delta > HM_PER_DAY_LIMIT * (span + 1) || (span >= 7 && delta / span > HM_PER_DAY_LIMIT)) {
          emitTransition(previous, "rate");
          rateMarked = true;
        }
      }
      while (anchorIdx + 1 < run.length && dayGap(run[anchorIdx + 1].tanggal, date) >= 7) anchorIdx++;
      const anchor = run[anchorIdx];
      if (anchor && !rateMarked) {
        const span = dayGap(anchor.tanggal, date), delta = current.hm! - anchor.hm!;
        if (span >= 7 && delta / span > HM_PER_DAY_LIMIT) emitTransition(anchor, "rate");
      }
      run.push(current);
      previous = current;
    }
  }
  return result;
}

/** An invalid reading at either endpoint (even when its previous reading is
 * before the interval) is suspect. A problem entirely older than the interval
 * does not alone invalidate a new installation. */
export function hmIssueInInterval(issues: readonly HmQualityIssue[] | undefined, from: string, to: string): HmQualityIssue | null {
  return issues?.find(i => i.code !== "invalid-date" && i.date >= from && i.date <= to) ?? null;
}
