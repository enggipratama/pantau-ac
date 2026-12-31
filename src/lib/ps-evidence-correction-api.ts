import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { signedIn } from "@/lib/app-auth";
import { requireSite,audit } from "@/lib/access.server";
import { getSql,withTransaction,type Sql } from "@/lib/db";
import { siteKode } from "@/lib/schemas";
import { lockEvents,mapEvent,type EventRow } from "@/lib/import-run";
import { attachWorkCategories,readWorkTaxonomy } from "@/lib/work-category-store";
import { applyEvidenceCorrection,correctionPreview,EvidenceCorrectionError,readEvidencePlans } from "@/lib/ps-evidence-correction";
import { hmWorkEmployees,mechanicSnapshot,replaceHmWorkMechanics,HmWorkError } from "./hm-work-store";
import { psFromEvent,psIntervalAt } from "./ps-planning";
import { clean } from "./import-plan";
import { todayInWita } from "@/lib/engine";
const id=z.number().int().positive();
const inputs=z.object({site:siteKode,eventId:id});
const hm=z.number().int().min(0).max(10_000_000);
async function contextFor(tx:Sql,siteId:number,eventId:number,lock=false){
  const source=await tx<{cn_unit:string}>`select cn_unit from events where site_id=${siteId} and id=${eventId}`;
  if(!source.length)return {plans:[],events:[]};
  const cn=source[0].cn_unit;
  const plans=await readEvidencePlans(tx,siteId,cn,lock);
  if(!plans.some(p=>Number(p.source_event_id)===eventId))return {plans:[],events:[]};
  const events=await tx<EventRow>`select id,jenis,cn_unit,tanggal,hm,komponen,problem,mechanic_name,to_jsonb(events)->>'note' as note from events where site_id=${siteId} and cn_unit=${cn}`;
  return {plans,events:attachWorkCategories(events.map(mapEvent),await readWorkTaxonomy(tx,siteId))};
}
export const getLinkedPsEvidence=createServerFn({method:"POST"}).middleware([signedIn]).validator(inputs).handler(async({data,context})=>{
  const a=await requireSite(context.userId,data.site,"write");
  const sql=await getSql();
  const {plans,events}=await contextFor(sql,a.site.id,data.eventId);
  const preview=correctionPreview(plans,events,data.eventId);
  if(!preview)return null;
  const linkedBacklog=preview.canDelete&&(await sql`select id from part_backlogs where site_id=${a.site.id} and completed_event_id=${data.eventId}`).length>0;
  return {...preview,canDelete:preview.canDelete&&!linkedBacklog,linkedBacklog};
});
export const correctLinkedPsEvidence=createServerFn({method:"POST"}).middleware([signedIn]).validator(inputs.extend({
  psId:id,expectedDate:z.string().max(10),expectedHm:hm.nullable(),expectedActualDate:z.string().max(10),expectedActualHm:hm,
  reason:z.string().trim().min(3).max(500),confirmed:z.literal(true),mode:z.enum(["edit","replace"]),
  date:z.string().max(10).optional(),hm:hm.optional(),replacementId:id.optional(),deleteOld:z.boolean().optional(),
  problem:z.string().max(120).nullable().optional(),mechanicName:z.string().max(120).optional(),mechanicIds:z.array(id).max(30).optional(),note:z.string().max(1000).optional(),
})).handler(async({data,context})=>{
  const a=await requireSite(context.userId,data.site,"write");
  try{return await withTransaction(async tx=>{
    await lockEvents(tx,a.site.id);
    const {plans,events}=await contextFor(tx,a.site.id,data.eventId,true);
    const result=await applyEvidenceCorrection(tx,a.site.id,context.userId,plans,events,data,todayInWita());
    if(data.mode==="edit"&&data.note!==undefined){
      const source=result.before.source,plan=result.before.plan;
      const problem=clean(data.problem??"")||null,suppliedName=data.mechanicIds!==undefined?"":data.mechanicName===undefined?source.mechanicName??"":clean(data.mechanicName),note=data.note.trim();
      const taxonomy=await readWorkTaxonomy(tx,a.site.id);
      const expectedTier=psIntervalAt(Number(plan.actual_target_hm??plan.milestone_hm));
      if(problem&&problem!==source.problem&&(expectedTier==null||psFromEvent(attachWorkCategories([{...source,problem}],taxonomy)[0])!==expectedTier))
        throw new HmWorkError("Jenis pekerjaan tidak sesuai PS yang terhubung. Pilih jenis PS tersebut atau kosongkan.");
      if(source.problem&&psFromEvent(source)!=null&&!problem)throw new HmWorkError("Jenis PS pada bukti ini tidak boleh dihapus.");
      const changedMechanic=data.mechanicIds!==undefined||suppliedName!==(source.mechanicName??"");
      const employees=await hmWorkEmployees(tx,a.site.id,problem,suppliedName,changedMechanic,data.mechanicIds,source.id);
      const mechanicName=changedMechanic?mechanicSnapshot(employees):source.mechanicName??"";
      await tx`update events set problem=${problem},mechanic_name=${mechanicName||null},note=${note} where site_id=${a.site.id} and id=${source.id}`;
      if(changedMechanic){
        const beforeIds=await tx<{employee_id:number}>`select employee_id from event_mechanics where site_id=${a.site.id} and event_id=${source.id}`;
        await replaceHmWorkMechanics(tx,a.site.id,source.id,context.userId,employees);
        await audit(tx,{viewer:a.viewer,siteId:a.site.id,aksi:"ubah",entitas:"event_mechanic",entitasId:source.id,ringkasan:"Koreksi identitas mekanik pada bukti PS",before:{mechanicIds:beforeIds.map(e=>Number(e.employee_id)),mechanicName:source.mechanicName},after:{mechanicIds:employees.map(e=>e.id),mechanicName}});
      }
      result.after.source={...result.after.source,problem,mechanicName:mechanicName||null,note};
    }
    await audit(tx,{viewer:a.viewer,siteId:a.site.id,aksi:"ubah",entitas:"planning_ps",entitasId:data.psId,ringkasan:"Koreksi bukti PS "+result.before.plan.cn_unit,...result});
    return {ok:true as const};
  });}catch(err){return {ok:false as const,message:err instanceof EvidenceCorrectionError||err instanceof HmWorkError?err.message:"Koreksi bukti PS gagal. Tidak ada perubahan yang tersimpan."};}
});
