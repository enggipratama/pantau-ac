import type { EventRec } from "@/lib/engine";

/** Link only verified work records; a mechanic name is not an identity. */
export function scopedMechanicEvents(
  verifiedIds: readonly number[],
  eventsById: ReadonlyMap<number, EventRec>,
  unitSections: ReadonlyMap<string, string>,
  sections: readonly string[],
): EventRec[] {
  const allowed = new Set(sections);
  return [...new Set(verifiedIds)].flatMap(id => {
    const event = eventsById.get(id);
    if (!event || (event.jenis !== "GANTI KOMPONEN"&&!event.problem?.trim())) return [];
    const section = unitSections.get(event.cn) ?? "Section belum diisi";
    return !allowed.size || allowed.has(section) ? [event] : [];
  }).sort((a,b) => b.tanggal.localeCompare(a.tanggal) || b.id-a.id);
}
