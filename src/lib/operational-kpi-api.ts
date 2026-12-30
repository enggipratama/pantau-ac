import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { signedIn } from "@/lib/app-auth";
import { requireSite } from "@/lib/access.server";
import { getSql } from "@/lib/db";
import { siteKode } from "@/lib/schemas";
import type { KpiSources, KpiPs, KpiBacklog, KpiMechanic } from "@/lib/operational-kpi";

/** Aggregate inputs only, all explicitly site-scoped. No history writes or new tables. */
export const getOperationalKpiSources=createServerFn({method:"GET"}).middleware([signedIn]).validator(z.object({site:siteKode})).handler(async({data,context}):Promise<KpiSources&{siteCode:string}>=>{
  const {setResponseHeader}=await import("@tanstack/react-start/server");
  setResponseHeader("Cache-Control","private, no-store");
  const a=await requireSite(context.userId,data.site,"read"),sql=await getSql();
  const tables=await sql<{ps:string|null;backlog:string|null;mechanics:string|null}>`select to_regclass('public.ps_service_plans')::text as ps,
    to_regclass('public.part_backlogs')::text as backlog,to_regclass('public.event_mechanics')::text as mechanics`;
  const existing=tables[0];
  const [ps,backlogs,mechanics]=await Promise.all([
    existing?.ps?sql<KpiPs>`select id,cn_unit as cn,kind,state,milestone_hm as milestone,planned_date::text as "plannedDate",
      actual_date::text as "actualDate",actual_hm as "actualHm",source_event_id as "sourceEventId",
      (to_jsonb(ps_service_plans)->>'actual_target_hm')::integer as "actualTargetHm"
      from ps_service_plans where site_id=${a.site.id} order by actual_date desc nulls last,id desc`:Promise.resolve(null),
    existing?.backlog?sql<KpiBacklog>`select id,cn_unit as cn,component_name as component,work_status as "workStatus",
      procurement_status as "procurementStatus",target_date::text as "targetDate",qty_needed as "qtyNeeded",qty_received as "qtyReceived",unit_name as "unitName"
      from part_backlogs where site_id=${a.site.id} and work_status in ('open','scheduled') order by target_date nulls last,id desc`:Promise.resolve(null),
    existing?.mechanics?sql<KpiMechanic>`select em.employee_id as "employeeId",emp.full_name as name,emp.nrp,ev.id as "eventId"
      from event_mechanics em join employees emp on emp.id=em.employee_id
      join employee_sites es on es.employee_id=em.employee_id and es.site_id=em.site_id
      join events ev on ev.id=em.event_id and ev.site_id=em.site_id
      where em.site_id=${a.site.id} and (ev.jenis='GANTI KOMPONEN' or ev.problem is not null) order by emp.full_name,ev.id`:Promise.resolve(null),
  ]);
  return {siteCode:a.site.kode,ps:ps?.map(p=>({...p,id:Number(p.id),milestone:Number(p.milestone),actualHm:p.actualHm==null?null:Number(p.actualHm),actualTargetHm:p.actualTargetHm==null?null:Number(p.actualTargetHm),sourceEventId:p.sourceEventId==null?null:Number(p.sourceEventId)}))??null,
    backlogs:backlogs?.map(b=>({...b,id:Number(b.id),qtyNeeded:Number(b.qtyNeeded),qtyReceived:Number(b.qtyReceived)}))??null,
    mechanics:mechanics?.map(m=>({...m,employeeId:Number(m.employeeId),eventId:Number(m.eventId)}))??null};
});
