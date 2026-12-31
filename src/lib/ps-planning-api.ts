import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { activePsMechanicNames, mechanicTeamIds, readPsMechanicTeams, writePsMechanicTeam } from "@/lib/ps-mechanic-team";
import { psNominalHmSchema, psActualHmSchema } from "@/lib/ps-planning-input";
import { signedIn } from "@/lib/app-auth";
import { requireSite, audit } from "@/lib/access.server";
import { getSql, withTransaction, type Sql } from "@/lib/db";
import { siteKode } from "@/lib/schemas";
import { dateIssue, hmIssues } from "@/lib/import-plan";
import { hmIssueInInterval, scanHmQuality } from "@/lib/hm-quality";
import { lockEvents, mapEvent, type EventRow } from "@/lib/import-run";
import { isRealIsoDate, todayInWita } from "@/lib/engine";
import { attachWorkCategories, readWorkTaxonomy, type WorkTaxonomy } from "@/lib/work-category-store";
import { psIntervalAt, psFromEvent, psActualMilestone, psCatchUpTargets, psCatchUpCovered, psCatchUpEvidenceMatches, proposePsBaseline, samePsBaselineProposal, psScheduleIssue, PS_BASELINE_BATCH_LIMIT, type PsRecord } from "@/lib/ps-planning";

type DbRow = {
  id:number;cn_unit:string;milestone_hm:number;kind:PsRecord["kind"];state:PsRecord["state"];
  planned_date:string|null;assigned_employee_id:number|null;assigned_name:string;
  actual_date:string|null;actual_hm:number|null;actual_mechanic_name:string;actual_employee_id:number|null;
  source_event_id:number|null;note:string;actual_target_hm?:number|null;catch_up_reason?:string;return_reason:string;verified_at:string|null;verified_by_name?:string|null;
};
const numberOrNull=(n:number|null)=>n==null?null:Number(n);
const mapRecord=(r:DbRow):PsRecord=>({
  id:Number(r.id),cn:r.cn_unit,milestone:Number(r.milestone_hm),kind:r.kind,state:r.state,
  plannedDate:r.planned_date,assignedEmployeeId:numberOrNull(r.assigned_employee_id),assignedName:r.assigned_name,
  actualDate:r.actual_date,actualHm:numberOrNull(r.actual_hm),actualMechanicName:r.actual_mechanic_name,
  actualEmployeeId:numberOrNull(r.actual_employee_id),sourceEventId:numberOrNull(r.source_event_id),
  note:r.note,actualTargetHm:numberOrNull(r.actual_target_hm??null),catchUpReason:r.catch_up_reason??"",returnReason:r.return_reason,verifiedAt:r.verified_at?new Date(r.verified_at).toISOString():null,verifiedByName:r.verified_by_name??null,
});
const unitSchema=z.object({site:siteKode,cn:z.string().trim().min(1).max(40)});
const milestone=psNominalHmSchema;
const id=z.number().int().positive();
const hm=psActualHmSchema;
const actual=unitSchema.extend({milestone,actualDate:z.string().max(10),actualHm:hm,sourceEventId:id.nullable(),actualEmployeeId:id.nullable(),actualEmployeeIds:z.array(id).max(50).optional(),note:z.string().trim().max(1000)});
const actualWithCatchUp=actual.extend({
  actualTargetHm:milestone.nullable().optional(),
  catchUpReason:z.string().trim().max(500).optional(),
  catchUpConfirmed:z.boolean().optional(),
});
const planSchema=unitSchema.extend({milestone,plannedDate:z.string().max(10).nullable(),employeeId:id.nullable(),employeeIds:z.array(id).max(50).optional(),clearPlan:z.boolean().optional()});
const decisionSchema=unitSchema.extend({id,decision:z.enum(["verify","return"]),reason:z.string().trim().max(500).default(""),catchUpConfirmed:z.boolean().optional()});
class Reject extends Error {}
const fail=(message:string)=>({ok:false as const,message});
const errorResult=(err:unknown)=>err instanceof Reject?fail(err.message):fail("Gagal menyimpan Planning Service. Silakan ulangi.");
async function rowsFor(tx:Sql,siteId:number,cn:string) {
  return tx<DbRow>`select * from ps_service_plans where site_id=${siteId} and cn_unit=${cn} order by milestone_hm desc for update`;
}
async function lockUnit(tx:Sql,siteId:number,cn:string) {
  // Same lock as Catat/import so historical readings and PS verification cannot race.
  await lockEvents(tx,siteId);
  const units=await tx<{status:string}>`select status from units where site_id=${siteId} and cn_unit=${cn} for update`;
  if(units[0]?.status!=="Aktif")throw new Reject("Unit tidak aktif atau tidak terdaftar di site ini.");
}
async function siteEmployee(tx:Sql,siteId:number,ids:number[]) {
  const names=await activePsMechanicNames(tx,siteId,ids);
  if(names===null)throw new Reject("Mekanik tidak aktif atau bukan anggota site ini.");
  return names;
}
async function actualTeamFor(tx:Sql,siteId:number,id:number) {
  const ids=(await readPsMechanicTeams(tx,siteId)).filter(row=>row.role==="actual"&&Number(row.ps_id)===id).map(row=>Number(row.employee_id));
  return ids.length?ids:undefined;
}
async function unitEvents(tx:Sql,siteId:number,cn:string,taxonomy?:WorkTaxonomy) {
  const events=await tx<EventRow>`select id,jenis,cn_unit,tanggal,hm,komponen,problem,mechanic_name from events where site_id=${siteId} and cn_unit=${cn}`;
  return attachWorkCategories(events.map(mapEvent),taxonomy??await readWorkTaxonomy(tx,siteId));
}
async function checkActual(tx:Sql,siteId:number,cn:string,date:string,actualHm:number,sourceId:number|null,target:number,recordId:number|null,employeeIds:number[],materialize:boolean,taxonomy?:WorkTaxonomy,requireMatchingPs=false,rejectDifferentPs=false) {
  const issue=dateIssue(date,todayInWita());if(issue)throw new Reject(issue);
  const events=await unitEvents(tx,siteId,cn,taxonomy);
  const hmIssue=hmIssues(events,date,actualHm);if(hmIssue)throw new Reject(hmIssue);
  const [prior]=await tx<{actual_date:string|null}>`select actual_date from ps_service_plans where site_id=${siteId} and cn_unit=${cn}
    and state='verified' and actual_date<=${date} and milestone_hm<${target}
    and (${recordId}::bigint is null or id<>${recordId}::bigint) order by milestone_hm desc limit 1`;
  const anomaly=hmIssueInInterval(scanHmQuality(events,todayInWita()).get(cn),prior?.actual_date??"1900-01-01",date);
  if(anomaly)throw new Reject(anomaly.label+": "+anomaly.detail+". Periksa riwayat HM sebelum verifikasi PS.");

  const ps=psIntervalAt(target);
  // A linked record is evidence, not an automatic claim that a full PS was completed.
  const match=events.filter(e=>e.tanggal===date&&e.hm===actualHm);
  const psMatches=match.filter(e=>ps!=null&&psFromEvent(e)===ps);
  const explicit=sourceId==null?null:match.find(e=>e.id===sourceId);
  if(sourceId!=null&&!explicit)throw new Reject("Catatan sumber tidak sesuai unit, HM, atau tanggal.");
  const used=await tx<{source_event_id:number}>`select source_event_id from ps_service_plans where site_id=${siteId} and cn_unit=${cn}
    and source_event_id is not null and (${recordId}::bigint is null or id<>${recordId}::bigint)`;
  const taken=new Set(used.map(e=>Number(e.source_event_id)));
  if(requireMatchingPs&&!psCatchUpEvidenceMatches(explicit,cn,date,actualHm,target))throw new Reject("Pilih catatan Catat pada tanggal/HM yang sama dengan jenis PS aktual yang lebih tinggi.");
  if(rejectDifferentPs&&explicit&&psFromEvent(explicit)!=null&&psFromEvent(explicit)!==ps)throw new Reject("Jenis PS pada catatan sumber berbeda dari target PS aktual.");
  if(explicit?.jenis==="UPDATE HM"&&explicit.problem&&psFromEvent(explicit)!==ps)throw new Reject("Jenis pekerjaan pada catatan HM bukan PS yang dipilih.");
  if(explicit&&taken.has(explicit.id))throw new Reject("Catatan sumber sudah digunakan untuk PS lain.");
  const chosen=explicit??[...psMatches,...match.filter(e=>e.jenis==="UPDATE HM"&&!e.problem),...match.filter(e=>e.jenis!=="UPDATE HM")].find(e=>!taken.has(e.id))??null;
  let eventId=chosen?.id??null;
  let mechanicName=await siteEmployee(tx,siteId,employeeIds);
  // Use the actual verified mechanic identities on Catat, never copy planned assignment.
  if(!mechanicName && psMatches.length){
    const names=await tx<{id:number;full_name:string}>`select distinct emp.id,emp.full_name from event_mechanics em join employees emp on emp.id=em.employee_id
      join employee_sites es on es.employee_id=em.employee_id and es.site_id=em.site_id
      join events ev on ev.id=em.event_id and ev.site_id=em.site_id where em.site_id=${siteId}
      and ev.cn_unit=${cn} and ev.tanggal=${date} and ev.hm=${actualHm} and ev.id=any(${psMatches.map(e=>e.id)}::int[]) order by emp.full_name`;
    mechanicName=names.map(n=>n.full_name).join(", ");
    employeeIds=names.map(n=>Number(n.id));
  }
  if(materialize&&eventId==null){
    if(match.length)throw new Reject("Catatan HM pada tanggal ini sudah digunakan atau jenis pekerjaannya tidak sesuai PS. Pilih bukti PS yang benar.");
    // Service without replacement must not create a fake part event.
    const event=await tx<{id:number}>`insert into events(site_id,jenis,cn_unit,tanggal,hm,komponen,problem)
      values(${siteId},'UPDATE HM',${cn},${date},${actualHm},null,null) returning id`;
    eventId=Number(event[0].id);
  }
  return {eventId,mechanicName,employeeIds};
}
function requireNext(rows:DbRow[],target:number){
  const last=rows.find(r=>r.state==="verified");
  if(!last)throw new Reject("Isi dan konfirmasi acuan PS terakhir terlebih dahulu.");
  if(psActualMilestone({milestone:Number(last.milestone_hm),actualTargetHm:numberOrNull(last.actual_target_hm??null)})+250!==target||psIntervalAt(target)==null)throw new Reject("Jadwal PS telah berubah. Muat ulang daftar.");
  return last;
}
async function hasPsCatchUpSchema(sql:Sql):Promise<boolean>{
  const cols=await sql<{available:boolean}>`select count(*)=2 as available from information_schema.columns
    where table_schema='public' and table_name='ps_service_plans' and column_name in ('actual_target_hm','catch_up_reason')`;
  return cols[0]?.available===true;
}
function validateCatchUp(target:number,actualTarget:number,actualHm:number,reason:string,confirmed:boolean|undefined){
  if(!psCatchUpTargets(target,actualHm).includes(actualTarget))throw new Reject("PS susulan harus mencakup seluruh target PS yang lebih kecil dan tidak boleh melampaui HM aktual.");
  if(!confirmed||reason.trim().length<3)throw new Reject("Konfirmasi cakupan PS dan isi alasan PS susulan.");
}
async function clearCatchUp(tx:Sql,siteId:number,row:DbRow){
  if(row.actual_target_hm!=null)await tx`update ps_service_plans set actual_target_hm=null,catch_up_reason='' where site_id=${siteId} and id=${row.id}`;
}
export const getPsWorkspace=createServerFn({method:"GET"}).middleware([signedIn]).validator(z.object({site:siteKode})).handler(async({data,context})=>{
  const {setResponseHeader}=await import("@tanstack/react-start/server");
  setResponseHeader("Cache-Control","private, no-store");
  const a=await requireSite(context.userId,data.site,"read");const sql=await getSql();
  // During failover, a standby may lag a new expand-only migration until the next sync.
  // Isolate an unavailable Planning feature rather than break the rest of the app.
  const exists=await sql<{name:string|null}>`select to_regclass('public.ps_service_plans')::text as name`;
  if(!exists[0]?.name)return {siteCode:a.site.kode,available:false,catchUpAvailable:false,records:[] as PsRecord[],employees:[] as {id:number;name:string;nrp:string}[]};
  const [records,employees,catchUpAvailable,teams]=await Promise.all([
    sql<DbRow>`select p.*,u.name as verified_by_name from ps_service_plans p left join "user" u on u.id=p.verified_by
      where p.site_id=${a.site.id} order by p.cn_unit,p.milestone_hm desc`,
    sql<{id:number;full_name:string;nrp:string}>`select e.id,e.full_name,e.nrp from employees e join employee_sites es on es.employee_id=e.id
      where es.site_id=${a.site.id} and es.active=true and e.status='Aktif' order by e.full_name`,
    hasPsCatchUpSchema(sql),
    readPsMechanicTeams(sql,a.site.id),
  ]);
  return {siteCode:a.site.kode,available:true,catchUpAvailable,records:records.map(row=>{const record=mapRecord(row);const ids=(role:"assigned"|"actual")=>teams.filter(t=>Number(t.ps_id)===record.id&&t.role===role).map(t=>Number(t.employee_id));return {...record,assignedEmployeeIds:mechanicTeamIds(record.assignedEmployeeId,ids("assigned").length?ids("assigned"):undefined),actualEmployeeIds:mechanicTeamIds(record.actualEmployeeId,ids("actual").length?ids("actual"):undefined)};}),employees:employees.map(e=>({id:Number(e.id),name:e.full_name,nrp:e.nrp}))};
});
export const savePsBaseline=createServerFn({method:"POST"}).middleware([signedIn]).validator(actual).handler(async({data,context})=>{
  const a=await requireSite(context.userId,data.site,"write");
  if((data.milestone!==0&&psIntervalAt(data.milestone)==null)||(data.milestone===0&&data.actualHm!==0))return fail("Target HM harus kelipatan 250. Awal unit 0 HM hanya untuk meter 0.");
  try{return await withTransaction(async tx=>{
    await lockUnit(tx,a.site.id,data.cn);const rows=await rowsFor(tx,a.site.id,data.cn);
    if(rows.some(r=>r.kind==="service"))throw new Reject("Acuan tidak dapat diubah setelah jadwal atau realisasi PS dibuat.");
    const old=rows[0];const verified=await checkActual(tx,a.site.id,data.cn,data.actualDate,data.actualHm,data.sourceEventId,data.milestone,old?.id??null,mechanicTeamIds(data.actualEmployeeId,data.actualEmployeeIds),true);
    if(old)await tx`update ps_service_plans set milestone_hm=${data.milestone},actual_date=${data.actualDate},actual_hm=${data.actualHm},
      actual_mechanic_name=${verified.mechanicName},actual_employee_id=${mechanicTeamIds(data.actualEmployeeId,data.actualEmployeeIds)[0]??null},source_event_id=${verified.eventId},note=${data.note},verified_by=${context.userId},verified_at=now(),updated_by=${context.userId},updated_at=now()
      where site_id=${a.site.id} and id=${old.id}`;
    else await tx`insert into ps_service_plans(site_id,cn_unit,milestone_hm,kind,state,actual_date,actual_hm,actual_mechanic_name,actual_employee_id,source_event_id,note,verified_by,verified_at,created_by,updated_by)
      values(${a.site.id},${data.cn},${data.milestone},'baseline','verified',${data.actualDate},${data.actualHm},${verified.mechanicName},${mechanicTeamIds(data.actualEmployeeId,data.actualEmployeeIds)[0]??null},${verified.eventId},${data.note},${context.userId},now(),${context.userId},${context.userId})`;
    await writePsMechanicTeam(tx,a.site.id,data.cn,data.milestone,"actual",verified.employeeIds);
    await audit(tx,{viewer:a.viewer,siteId:a.site.id,aksi:old?"ubah":"tambah",entitas:"planning_ps",entitasId:data.cn,ringkasan:"Konfirmasi acuan PS "+data.cn,before:old,after:{...data,...verified}});
    return {ok:true as const};
  });}catch(err){return errorResult(err);}
});
// Batch approval is explicit; validate every proposal again under the same
// site-scoped lock as Catat. Any stale/conflicting row rolls back the whole batch.
const baselineProposalSchema=z.object({cn:z.string().trim().min(1).max(40),sourceEventId:id,actualDate:z.string().max(10),actualHm:hm,milestone});
export const savePsBaselines=createServerFn({method:"POST"}).middleware([signedIn]).validator(z.object({site:siteKode,proposals:z.array(baselineProposalSchema).min(1).max(PS_BASELINE_BATCH_LIMIT)})).handler(async({data,context})=>{
  const a=await requireSite(context.userId,data.site,"write");
  const proposals=[...data.proposals].sort((x,y)=>x.cn.localeCompare(y.cn));
  if(new Set(proposals.map(p=>p.cn)).size!==proposals.length)return fail("Unit ganda pada pilihan acuan.");
  try{return await withTransaction(async tx=>{
    await lockEvents(tx,a.site.id);
    const taxonomy=await readWorkTaxonomy(tx,a.site.id);
    for(const p of proposals){
      const unit=await tx<{status:string}>`select status from units where site_id=${a.site.id} and cn_unit=${p.cn} for update`;
      if(unit[0]?.status!=="Aktif")throw new Reject(p.cn+": unit tidak aktif atau bukan dari site ini.");
      if((await rowsFor(tx,a.site.id,p.cn)).length)throw new Reject(p.cn+": acuan atau jadwal sudah ada. Muat ulang daftar.");
      const latest=proposePsBaseline(p.cn,await unitEvents(tx,a.site.id,p.cn,taxonomy),todayInWita());
      if(!samePsBaselineProposal(latest,p))throw new Reject(p.cn+": usulan acuan berubah. Muat ulang daftar.");
      const verified=await checkActual(tx,a.site.id,p.cn,p.actualDate,p.actualHm,p.sourceEventId,p.milestone,null,[],false,taxonomy);
      if(verified.eventId!==p.sourceEventId)throw new Reject(p.cn+": catatan sumber tidak lagi cocok.");
      const note="Konfirmasi acuan dari riwayat PS";
      await tx`insert into ps_service_plans(site_id,cn_unit,milestone_hm,kind,state,actual_date,actual_hm,actual_mechanic_name,actual_employee_id,source_event_id,note,verified_by,verified_at,created_by,updated_by)
        values(${a.site.id},${p.cn},${p.milestone},'baseline','verified',${p.actualDate},${p.actualHm},${verified.mechanicName},null,${p.sourceEventId},${note},${context.userId},now(),${context.userId},${context.userId})`;
      await writePsMechanicTeam(tx,a.site.id,p.cn,p.milestone,"actual",verified.employeeIds);
      await audit(tx,{viewer:a.viewer,siteId:a.site.id,aksi:"tambah",entitas:"planning_ps",entitasId:p.cn,ringkasan:"Konfirmasi acuan PS "+p.cn,after:{...p,...verified,note}});
    }
    return {ok:true as const,confirmed:proposals.length};
  });}catch(err){return errorResult(err);}
});
export const setPsSchedule=createServerFn({method:"POST"}).middleware([signedIn]).validator(planSchema).handler(async({data,context})=>{
  const a=await requireSite(context.userId,data.site,"write");
  if(data.plannedDate!=null&&!isRealIsoDate(data.plannedDate))return fail("Tanggal tidak valid.");
  try{return await withTransaction(async tx=>{
    await lockUnit(tx,a.site.id,data.cn);const rows=await rowsFor(tx,a.site.id,data.cn);requireNext(rows,data.milestone);
    const old=rows.find(r=>r.state!=="verified");if(old?.state==="pending")throw new Reject("Realisasi menunggu verifikasi; jadwal tidak dapat diubah.");
    const ids=mechanicTeamIds(data.employeeId,data.employeeIds);
    const issue=psScheduleIssue(Boolean(old),data.plannedDate,ids[0]??null,data.clearPlan);if(issue)throw new Reject(issue);
    const name=await siteEmployee(tx,a.site.id,ids);
    if(old&&data.clearPlan)await tx`delete from ps_service_plans where site_id=${a.site.id} and id=${old.id}`;
    else if(old)await tx`update ps_service_plans set planned_date=${data.plannedDate},assigned_employee_id=${ids[0]??null},assigned_name=${name},
      updated_by=${context.userId},updated_at=now() where site_id=${a.site.id} and id=${old.id}`;
    else await tx`insert into ps_service_plans(site_id,cn_unit,milestone_hm,state,planned_date,assigned_employee_id,assigned_name,created_by,updated_by)
      values(${a.site.id},${data.cn},${data.milestone},'planned',${data.plannedDate},${ids[0]??null},${name},${context.userId},${context.userId})`;
    if(!data.clearPlan)await writePsMechanicTeam(tx,a.site.id,data.cn,data.milestone,"assigned",ids);
    await audit(tx,{viewer:a.viewer,siteId:a.site.id,aksi:"ubah",entitas:"planning_ps",entitasId:data.cn,ringkasan:(data.clearPlan?"Hapus rencana PS ":"Atur jadwal PS ")+data.cn,before:old,after:{...data,name}});
    return {ok:true as const};
  });}catch(err){return errorResult(err);}
});
export const submitPsActual=createServerFn({method:"POST"}).middleware([signedIn]).validator(actualWithCatchUp).handler(async({data,context})=>{
  const a=await requireSite(context.userId,data.site,"write");
  try{return await withTransaction(async tx=>{
    await lockUnit(tx,a.site.id,data.cn);const rows=await rowsFor(tx,a.site.id,data.cn);const last=requireNext(rows,data.milestone);
    if(data.actualDate<last.actual_date!||data.actualHm<Number(last.actual_hm))throw new Reject("Tanggal atau HM lebih awal dari PS terakhir.");
    if(data.actualHm===Number(last.actual_hm)&&data.actualDate===last.actual_date)throw new Reject("Realisasi sama dengan PS terakhir.");
    const old=rows.find(r=>r.state!=="verified");
    if(old?.state==="pending")throw new Reject("Realisasi sudah menunggu verifikasi. Kembalikan dahulu jika perlu koreksi.");
    const higherTarget=data.actualTargetHm??null;
    const reason=data.catchUpReason??"";
    if(higherTarget!=null){
      if(!await hasPsCatchUpSchema(tx))throw new Reject("PS susulan belum tersedia di database aktif.");
      validateCatchUp(data.milestone,higherTarget,data.actualHm,reason,data.catchUpConfirmed);
    }
    const result=await checkActual(tx,a.site.id,data.cn,data.actualDate,data.actualHm,data.sourceEventId,higherTarget??data.milestone,old?.id??null,mechanicTeamIds(data.actualEmployeeId,data.actualEmployeeIds),false,undefined,higherTarget!=null,true);
    if(old)await tx`update ps_service_plans set state='pending',actual_date=${data.actualDate},actual_hm=${data.actualHm},actual_mechanic_name=${result.mechanicName},
      actual_employee_id=${mechanicTeamIds(data.actualEmployeeId,data.actualEmployeeIds)[0]??null},source_event_id=${result.eventId},note=${data.note},return_reason='',updated_by=${context.userId},updated_at=now()
      where site_id=${a.site.id} and id=${old.id}`;
    else await tx`insert into ps_service_plans(site_id,cn_unit,milestone_hm,state,actual_date,actual_hm,actual_mechanic_name,actual_employee_id,source_event_id,note,created_by,updated_by)
      values(${a.site.id},${data.cn},${data.milestone},'pending',${data.actualDate},${data.actualHm},${result.mechanicName},${mechanicTeamIds(data.actualEmployeeId,data.actualEmployeeIds)[0]??null},${result.eventId},${data.note},${context.userId},${context.userId})`;
    await writePsMechanicTeam(tx,a.site.id,data.cn,data.milestone,"actual",mechanicTeamIds(data.actualEmployeeId,data.actualEmployeeIds));
    if(higherTarget!=null)await tx`update ps_service_plans set actual_target_hm=${higherTarget},catch_up_reason=${reason}
      where site_id=${a.site.id} and cn_unit=${data.cn} and milestone_hm=${data.milestone}`;
    await audit(tx,{viewer:a.viewer,siteId:a.site.id,aksi:"catat",entitas:"planning_ps",entitasId:data.cn,ringkasan:"Ajukan realisasi PS "+data.cn,before:old,after:{...data,...result,coveredNominalHm:higherTarget!=null?psCatchUpCovered(data.milestone,higherTarget):[]}});
    return {ok:true as const};
  });}catch(err){return errorResult(err);}
});
export const reviewPsActual=createServerFn({method:"POST"}).middleware([signedIn]).validator(decisionSchema).handler(async({data,context})=>{
  const a=await requireSite(context.userId,data.site,"write");
  try{return await withTransaction(async tx=>{
    await lockUnit(tx,a.site.id,data.cn);const rows=await rowsFor(tx,a.site.id,data.cn);
    const old=rows.find(r=>Number(r.id)===data.id&&r.state==="pending");
    if(!old)throw new Reject("Realisasi tidak ditemukan atau sudah diproses.");
    const last=requireNext(rows,Number(old.milestone_hm));
    if(data.decision==="return"){
      if(data.reason.trim().length<3)throw new Reject("Isi alasan pengembalian.");
      await clearCatchUp(tx,a.site.id,old);
      await writePsMechanicTeam(tx,a.site.id,data.cn,Number(old.milestone_hm),"actual",[]);
      await tx`update ps_service_plans set state='planned',actual_date=null,actual_hm=null,actual_mechanic_name='',actual_employee_id=null,source_event_id=null,return_reason=${data.reason},updated_by=${context.userId},updated_at=now()
        where site_id=${a.site.id} and id=${old.id}`;
      await audit(tx,{viewer:a.viewer,siteId:a.site.id,aksi:"ubah",entitas:"planning_ps",entitasId:old.id,ringkasan:"Kembalikan realisasi PS "+data.cn,before:old,after:{reason:data.reason}});
      return {ok:true as const};
    }
    if(old.actual_date!<last.actual_date!||Number(old.actual_hm)<Number(last.actual_hm))throw new Reject("Realisasi lebih awal dari PS terakhir.");
    const higherTarget=numberOrNull(old.actual_target_hm??null);
    if(higherTarget!=null)validateCatchUp(Number(old.milestone_hm),higherTarget,Number(old.actual_hm),old.catch_up_reason??"",data.catchUpConfirmed);
    const result=await checkActual(tx,a.site.id,data.cn,old.actual_date!,Number(old.actual_hm),numberOrNull(old.source_event_id),higherTarget??Number(old.milestone_hm),Number(old.id),mechanicTeamIds(numberOrNull(old.actual_employee_id),await actualTeamFor(tx,a.site.id,Number(old.id))),true,undefined,higherTarget!=null);
    await writePsMechanicTeam(tx,a.site.id,data.cn,Number(old.milestone_hm),"actual",result.employeeIds);
    // The source reading and the approval commit in one transaction.
    await tx`update ps_service_plans set state='verified',source_event_id=${result.eventId},actual_mechanic_name=${result.mechanicName},verified_by=${context.userId},verified_at=now(),updated_by=${context.userId},updated_at=now()
      where site_id=${a.site.id} and id=${old.id}`;
    await audit(tx,{viewer:a.viewer,siteId:a.site.id,aksi:"verifikasi",entitas:"planning_ps",entitasId:old.id,ringkasan:"Verifikasi realisasi PS "+data.cn,before:old,after:{...old,...result,state:"verified",coveredNominalHm:higherTarget!=null?psCatchUpCovered(Number(old.milestone_hm),higherTarget):[]}});
    return {ok:true as const};
  });}catch(err){return errorResult(err);}
});

/** Reverse only the latest verified PS; original Catat records remain untouched.
 * A later plan must be cleared first so no downstream milestone silently changes. */
export const reopenLatestPs=createServerFn({method:"POST"}).middleware([signedIn]).validator(unitSchema.extend({id,reason:z.string().trim().min(3).max(500)})).handler(async({data,context})=>{
  const a=await requireSite(context.userId,data.site,"write");
  try{return await withTransaction(async tx=>{
    await lockUnit(tx,a.site.id,data.cn);const rows=await rowsFor(tx,a.site.id,data.cn);
    const old=rows[0];
    if(!old||Number(old.id)!==data.id||old.state!=="verified")throw new Reject("Hanya PS terakhir tanpa jadwal setelahnya yang dapat dikoreksi.");
    if(old.kind==="baseline"){
      await tx`delete from ps_service_plans where site_id=${a.site.id} and id=${old.id}`;
    }else{
      await clearCatchUp(tx,a.site.id,old);
      await writePsMechanicTeam(tx,a.site.id,data.cn,Number(old.milestone_hm),"actual",[]);
      await tx`update ps_service_plans set state='planned',actual_date=null,actual_hm=null,actual_mechanic_name='',actual_employee_id=null,
        source_event_id=null,verified_by=null,verified_at=null,return_reason=${data.reason},updated_by=${context.userId},updated_at=now()
        where site_id=${a.site.id} and id=${old.id}`;
    }
    await audit(tx,{viewer:a.viewer,siteId:a.site.id,aksi:"ubah",entitas:"planning_ps",entitasId:old.id,ringkasan:"Koreksi PS terakhir "+data.cn,before:old,after:{reason:data.reason,sourcePreserved:old.source_event_id}});
    return {ok:true as const};
  });}catch(err){return errorResult(err);}
});
