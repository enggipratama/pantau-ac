import type { Sql } from "./db.ts";

/** Change only an existing membership. Historical records and global employees stay intact. */
export async function updateEmployeeMembership(tx:Sql,siteId:number,employeeId:number,active:boolean):Promise<boolean> {
  const updated=await tx<{employee_id:number}>`update employee_sites set active=${active},
    ended_at=case when ${active} then null else now() end
    where employee_id=${employeeId} and site_id=${siteId} returning employee_id`;
  return updated.length===1;
}
