import type { Sql } from "./db";

export const mechanicTeamIds = (legacy: number|null|undefined, ids?: readonly number[]) =>
  [...new Set(ids ?? (legacy == null ? [] : [legacy]))];

export async function hasPsMechanicTeams(tx:Sql) {
  return Boolean((await tx<{name:string|null}>`select to_regclass('public.ps_service_mechanics')::text as name`)[0]?.name);
}

export async function readPsMechanicTeams(tx:Sql,siteId:number) {
  if(!await hasPsMechanicTeams(tx))return [];
  return tx<{ps_id:number;employee_id:number;role:"assigned"|"actual"}>`select m.ps_id,m.employee_id,m.role from ps_service_mechanics m join ps_service_plans p on p.id=m.ps_id where p.site_id=${siteId} order by m.employee_id`;
}

/** Caller holds site/PS lock and validates every selected member. Keeps legacy single FK usable. */
export async function writePsMechanicTeam(tx:Sql,siteId:number,cn:string,milestone:number,role:"assigned"|"actual",ids:number[]) {
  if(!await hasPsMechanicTeams(tx)){
    if(ids.length>1)throw new Error("Pilihan beberapa mekanik belum tersedia di database aktif.");
    return;
  }
  await tx`delete from ps_service_mechanics m using ps_service_plans p where m.ps_id=p.id and p.site_id=${siteId} and p.cn_unit=${cn} and p.milestone_hm=${milestone} and m.role=${role}`;
  for(const id of ids)await tx`insert into ps_service_mechanics(ps_id,employee_id,role) select p.id,${id},${role} from ps_service_plans p where p.site_id=${siteId} and p.cn_unit=${cn} and p.milestone_hm=${milestone}`;
}

export async function activePsMechanicNames(tx:Sql,siteId:number,ids:number[]) {
  if(!ids.length)return "";
  const e=await tx<{id:number;full_name:string}>`select e.id,e.full_name from employees e join employee_sites es on es.employee_id=e.id
    where es.site_id=${siteId} and es.active=true and e.status='Aktif' and e.id=any(${ids}::bigint[])`;
  if(e.length!==ids.length)return null;
  return ids.map(id=>e.find(row=>Number(row.id)===id)!.full_name).join(", ");
}
