import type { Sql } from "@/lib/db";
import { normalizeBiodata, type EmployeeBiodata } from "@/lib/employee-biodata";

export async function biodataAvailable(sql:Sql):Promise<boolean> {
  const r=await sql<{name:string|null}>`select to_regclass('public.employee_biodata')::text as name`;
  return Boolean(r[0]?.name);
}
export async function readEmployeeBiodata(sql:Sql,siteId:number,employeeId?:number):Promise<Map<number,EmployeeBiodata>> {
  const rows=await sql<{employee_id:number;birth_date:string|null;permit_number:string|null;permit_expiry:string|null;work_location:string|null}>`
    select employee_id,birth_date::text,permit_number,permit_expiry::text,work_location
    from employee_biodata where site_id=${siteId} and (${employeeId??null}::bigint is null or employee_id=${employeeId??null}::bigint)`;
  return new Map(rows.map(r=>[Number(r.employee_id),normalizeBiodata({birthDate:r.birth_date,permitNumber:r.permit_number,permitExpiry:r.permit_expiry,workLocation:r.work_location})]));
}
/** Caller has checked admin access and locked the site membership in its transaction. */
export async function saveEmployeeBiodata(tx:Sql,siteId:number,employeeId:number,b:EmployeeBiodata) {
  await tx`insert into employee_biodata(employee_id,site_id,birth_date,permit_number,permit_expiry,work_location)
    values(${employeeId},${siteId},${b.birthDate}::date,${b.permitNumber},${b.permitExpiry}::date,${b.workLocation})
    on conflict(employee_id,site_id) do update set birth_date=excluded.birth_date,permit_number=excluded.permit_number,
      permit_expiry=excluded.permit_expiry,work_location=excluded.work_location,updated_at=now()`;
}
