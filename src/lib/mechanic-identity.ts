import type { EventRec } from "./engine";

export type MechanicRef = { id: number; name: string; nrp: string; rawName?: string; rawNames?:string[] };
export type EventMechanic = { key: string; id: number | null; name: string; label: string; verified: boolean };

export const normalizeMechanicName = (name: string) => name.trim().replace(/\s+/g, " ").toLocaleLowerCase("id-ID");
export function splitMechanicNames(raw?: string | null): string[] {
  return [...new Map((raw ?? "").split(",").map(name => name.trim().replace(/\s+/g, " ")).filter(Boolean).map(name => [normalizeMechanicName(name), name])).values()];
}

/** Verified IDs distinguish identical names. Unverified historic text remains a
 * separate label; never infer that a raw name belongs to a current employee. */
export function verifiedMechanicRawKeys(refs: readonly MechanicRef[]): Set<string> {
  // Name snapshots may contain commas; those segments are not independent
  // legacy names when an actual identity link already covers the snapshot.
  return new Set(refs.flatMap(ref=>[ref.rawName||ref.name,...(ref.rawNames??[])].flatMap(splitMechanicNames).map(normalizeMechanicName)));
}
export function eventMechanics(event: Pick<EventRec,"mechanics"|"mechanicName"|"mechanicNameDisplay">): EventMechanic[] {
  const refs = [...new Map((event.mechanics ?? []).map(ref => [ref.id,ref])).values()];
  const linkedRawNames = verifiedMechanicRawKeys(refs);
  const names = splitMechanicNames(event.mechanicName ?? (refs.length ? "" : event.mechanicNameDisplay));
  return [
    ...refs.map(ref => ({key:"employee:"+ref.id,id:ref.id,name:ref.name,label:ref.name+" · "+ref.nrp,verified:true})),
    ...names.filter(name=>!linkedRawNames.has(normalizeMechanicName(name))).map(name=>({key:"legacy:"+normalizeMechanicName(name),id:null,name,label:name+" · Belum terverifikasi",verified:false})),
  ];
}

export function mechanicOptions(events: readonly Pick<EventRec,"mechanics"|"mechanicName"|"mechanicNameDisplay">[]) {
  return [...new Map(events.flatMap(eventMechanics).map(x=>[x.key,{value:x.key,label:x.label}])).values()].sort((a,b)=>a.label.localeCompare(b.label,"id"));
}
export function matchesMechanic(event: Pick<EventRec,"mechanics"|"mechanicName"|"mechanicNameDisplay">, key: string) {
  if(!key)return true;
  const mechanics=eventMechanics(event);
  return key==="__empty"?mechanics.length===0:mechanics.some(m=>m.key===key);
}
