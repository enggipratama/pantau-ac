import type { Sql } from "./db";
import { normalizeMechanicName, splitMechanicNames } from "./mechanic-identity";
export class HmWorkError extends Error {}
type Employee = {id:number; full_name:string; nrp:string; raw_name_snapshot?:string};

/** Exact ID resolution for new records. Older clients with names alone must
 * resolve each name to exactly one current site member (never first match). */
export async function resolveWorkMechanics(tx:Sql,siteId:number,mechanicName:string,mechanicIds?:readonly number[],existingEventId?:number):Promise<Employee[]> {
  const names=splitMechanicNames(mechanicName);
  if(mechanicIds?.length===0||mechanicIds===undefined&&!names.length)return [];
  const rows=await tx<Employee>`select e.id,e.full_name,e.nrp,em.raw_name_snapshot from employees e join employee_sites es on es.employee_id=e.id
    left join event_mechanics em on em.employee_id=e.id and em.site_id=es.site_id and em.event_id=${existingEventId??null}
    where es.site_id=${siteId} and ((es.active=true and e.status='Aktif') or em.event_id is not null)
      and (${mechanicIds??null}::bigint[] is null or e.id=any(${mechanicIds??null}::bigint[]))
    for share of e,es`;
  if(mechanicIds!==undefined){
    const ids=[...new Set(mechanicIds)];
    if(ids.length!==mechanicIds.length)throw new HmWorkError("Mekanik yang sama tidak perlu dipilih dua kali.");
    const found=ids.map(id=>rows.find(e=>Number(e.id)===id));
    if(found.some(e=>!e))throw new HmWorkError("Ada mekanik yang tidak terdaftar aktif di site ini. Pilih ulang dari daftar.");
    return found.map(e=>({...e!,id:Number(e!.id)}));
  }
  const employees=names.map(n=>rows.filter(e=>normalizeMechanicName(e.full_name)===normalizeMechanicName(n)));
  if(employees.some(e=>e.length!==1))throw new HmWorkError("Nama mekanik tidak unik atau bukan karyawan aktif di site ini. Pilih berdasarkan NRP.");
  return employees.map(e=>({...e[0],id:Number(e[0].id)}));
}

export function mechanicSnapshot(employees:readonly Employee[]):string {
  const names=employees.map(e=>e.raw_name_snapshot||e.full_name).join(", ");
  // Preserve the existing DB/import text limit; don't truncate or invent a name.
  if(names.length>120)throw new HmWorkError("Total nama mekanik melebihi batas 120 karakter.");
  return names;
}
export async function hmWorkEmployees(tx:Sql,siteId:number,problem:string|null,mechanicName:string,validateMechanics=true,mechanicIds?:readonly number[],existingEventId?:number){
  if(problem&&!(await tx`select 1 from problems where site_id=${siteId} and nama=${problem}`).length)throw new HmWorkError("Jenis pekerjaan belum ada di Data Master.");
  if((mechanicName||mechanicIds?.length)&&!problem)throw new HmWorkError("Pilih jenis pekerjaan jika mencatat mekanik.");
  if(!validateMechanics)return [];
  return resolveWorkMechanics(tx,siteId,mechanicName,mechanicIds,existingEventId);
}

/** Only call after an explicit identity change, not metadata-only edits. */
export async function replaceHmWorkMechanics(tx:Sql,siteId:number,eventId:number,userId:string,employees:{id:number;full_name:string;raw_name_snapshot?:string}[]){
  await tx`delete from event_mechanics where site_id=${siteId} and event_id=${eventId}`;
  await tx`delete from event_mechanic_reviews where site_id=${siteId} and event_id=${eventId}`;
  for(const e of employees)await tx`insert into event_mechanics(event_id,site_id,employee_id,raw_name_snapshot,linked_by)
    values(${eventId},${siteId},${e.id},${e.raw_name_snapshot||e.full_name},${userId}) on conflict(event_id,employee_id) do nothing`;
}
