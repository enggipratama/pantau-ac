import type { Sql } from "./db";
export class HmWorkError extends Error {}
export async function hmWorkEmployees(tx:Sql,siteId:number,problem:string|null,mechanicName:string,validateMechanics=true){
  if(problem&&!(await tx`select 1 from problems where site_id=${siteId} and nama=${problem}`).length)throw new HmWorkError("Jenis pekerjaan belum ada di Data Master.");
  if(mechanicName&&!problem)throw new HmWorkError("Pilih jenis pekerjaan jika mencatat mekanik.");
  if(!mechanicName||!validateMechanics)return [];
  const names=[...new Set(mechanicName.split(",").map(n=>n.trim().toLocaleLowerCase("id-ID")).filter(Boolean))];
  const rows=await tx<{id:number;full_name:string}>`select e.id,e.full_name from employees e join employee_sites es on es.employee_id=e.id
    where es.site_id=${siteId} and es.active=true and e.status='Aktif'`;
  const employees=names.map(n=>rows.filter(e=>e.full_name.trim().toLocaleLowerCase("id-ID")===n));
  if(employees.some(e=>e.length!==1))throw new HmWorkError("Nama mekanik tidak unik atau bukan karyawan aktif di site ini.");
  return employees.map(e=>e[0]);
}
export async function replaceHmWorkMechanics(tx:Sql,siteId:number,eventId:number,userId:string,employees:{id:number;full_name:string}[]){
  await tx`delete from event_mechanics where site_id=${siteId} and event_id=${eventId}`;
  for(const e of employees)await tx`insert into event_mechanics(event_id,site_id,employee_id,raw_name_snapshot,linked_by)
    values(${eventId},${siteId},${e.id},${e.full_name},${userId}) on conflict(event_id,employee_id) do nothing`;
}
