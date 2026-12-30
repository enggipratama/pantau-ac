import type { Sql } from "./db.ts";

/** Change only an existing membership. Historical records and global employees stay intact. */
export async function updateEmployeeMembership(tx:Sql,siteId:number,employeeId:number,active:boolean):Promise<boolean> {
  const updated=await tx<{employee_id:number}>`update employee_sites set active=${active},
    ended_at=case when ${active} then null else now() end
    where employee_id=${employeeId} and site_id=${siteId} returning employee_id`;
  return updated.length===1;
}

/** A local admin may edit global identity only when every other membership is
 * in a site they administer. Superadmin retains system-wide authority.
 * Membership/biodata edits never require this cross-site authorization. */
export async function blockedSharedIdentityIds(tx:Sql,siteId:number,employeeIds:readonly number[],userId:string,role:string):Promise<Set<number>>{
  if(role==="superadmin"||!employeeIds.length)return new Set();
  if(role!=="admin")return new Set(employeeIds);
  const blocked=await tx.query<{employee_id:number}>(
    "select distinct es.employee_id from employee_sites es where es.employee_id=any($1::bigint[]) and es.site_id<>$2 and not exists(select 1 from user_sites us where us.site_id=es.site_id and us.user_id=$3 and us.role='admin')",
    [employeeIds,siteId,userId]);
  return new Set(blocked.map(r=>Number(r.employee_id)));
}
export async function canEditSharedIdentity(tx:Sql,siteId:number,employeeId:number,userId:string,role:string):Promise<boolean>{
  return !(await blockedSharedIdentityIds(tx,siteId,[employeeId],userId,role)).has(employeeId);
}
