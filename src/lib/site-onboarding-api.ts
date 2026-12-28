import { createServerFn } from "@tanstack/react-start";
import { signedIn } from "@/lib/app-auth";
import { requireSite } from "@/lib/access.server";
import { getSql } from "@/lib/db";
import { siteSchema } from "@/lib/schemas";

/** Only the active site membership count, no employee identities or biodata. */
export const getSiteSetupEmployeeCount=createServerFn({method:"GET"})
  .middleware([signedIn]).validator(siteSchema)
  .handler(async({data,context})=>{
    const access=await requireSite(context.userId,data.site,"write");
    const sql=await getSql();
    const rows=await sql<{count:number}>`select count(*)::int count from employee_sites es join employees e on e.id=es.employee_id where es.site_id=${access.site.id} and es.active=true and e.status='Aktif'`;
    return Number(rows[0]?.count??0);
  });
