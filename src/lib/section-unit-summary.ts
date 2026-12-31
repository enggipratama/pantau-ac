import type { EventRec, PartRow, UnitRec } from "./engine";

export type UnitActivity = {
  unit: UnitRec;
  records: number;
  replacements: number;
  hmUpdates: number;
  installed: number;
  followUp: number;
  unknown: number;
  latest: EventRec | null;
};
export type SectionUnitSummary = { name: string; total: number; active: number; recorded: number; unrecorded: number; installed: number; followUp: number; unknown: number; units: UnitActivity[] };

/** Master units are the population. Events and current parts are separate counts, never inferred from each other. */
export function sectionUnitSummary(units: UnitRec[], events: EventRec[], parts: PartRow[], sectionOf: (unit: UnitRec) => string): SectionUnitSummary[] {
  const byUnit = new Map<string, UnitActivity>();
  for (const unit of units) {
    byUnit.set(unit.cn, { unit, records: 0, replacements: 0, hmUpdates: 0, installed: 0, followUp: 0, unknown: 0, latest: null });
  }
  for (const event of events) {
    const row = byUnit.get(event.cn);
    if (!row) continue;
    row.records++;
    if (event.jenis === "GANTI KOMPONEN") row.replacements++;
    else if (event.jenis === "UPDATE HM") row.hmUpdates++;
    if (!row.latest || event.tanggal > row.latest.tanggal || (event.tanggal === row.latest.tanggal && event.id > row.latest.id)) row.latest = event;
  }
  for (const part of parts) {
    const row = byUnit.get(part.cn);
    if (!row || !part.aktif) continue;
    row.installed++;
    if (row.unit.status!=="Aktif") continue;
    if (!part.status) row.unknown++;
    else if (part.status !== "AMAN") row.followUp++;
  }
  const groups = new Map<string, SectionUnitSummary>();
  for (const row of byUnit.values()) {
    const name = sectionOf(row.unit);
    const group = groups.get(name) ?? { name, total: 0, active: 0, recorded: 0, unrecorded: 0, installed: 0, followUp: 0, unknown: 0, units: [] };
    group.total++;
    if (row.unit.status === "Aktif") group.active++;
    if (row.records) group.recorded++; else group.unrecorded++;
    group.installed += row.installed;
    group.followUp += row.followUp;
    group.unknown += row.unknown;
    group.units.push(row);
    groups.set(name, group);
  }
  return [...groups.values()].sort((a,b)=>a.name.localeCompare(b.name,"id")).map(group=>({ ...group, units: group.units.sort((a,b)=>a.unit.cn.localeCompare(b.unit.cn,"id")) }));
}
