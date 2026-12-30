import type { Sql } from "./db";
import type { EventRec } from "./engine";
import { dateIssue, hmIssues } from "./import-plan";
import { psCatchUpTargets, psFromEvent, psIntervalAt } from "./ps-planning";

export type LinkedPsEvidence = {
  id:number;cn_unit:string;milestone_hm:number;actual_target_hm:number|null;kind:"baseline"|"service";state:"pending"|"verified"|"planned";
  actual_date:string|null;actual_hm:number|null;source_event_id:number|null;
};
export type EvidenceCorrection = { eventId:number;psId:number;expectedDate:string;expectedHm:number|null;expectedActualDate:string;expectedActualHm:number;reason:string;confirmed:boolean;
  mode:"edit"|"replace";date?:string;hm?:number;replacementId?:number;deleteOld?:boolean };

export class EvidenceCorrectionError extends Error {}
function reject(message:string):never{throw new EvidenceCorrectionError(message);}
export async function readEvidencePlans(tx:Sql,siteId:number,cn:string,lock=false){
  if(!(await tx<{name:string|null}>`select to_regclass('public.ps_service_plans')::text as name`)[0]?.name)return [];
  return tx.query<LinkedPsEvidence>(`select id,cn_unit,milestone_hm,(to_jsonb(p)->>'actual_target_hm')::int as actual_target_hm,kind,state,actual_date,actual_hm,source_event_id from ps_service_plans p where site_id=$1 and cn_unit=$2 order by milestone_hm`+(lock?" for update":""),[siteId,cn]);
}
export function replacementIssue(plan:LinkedPsEvidence,e:EventRec,plans:LinkedPsEvidence[]){
  if(e.cn!==plan.cn_unit||e.hm==null||e.tanggal!==plan.actual_date||e.hm!==Number(plan.actual_hm))return "Catatan pengganti harus sesuai tanggal dan HM realisasi PS.";
  if(plans.some(p=>Number(p.id)!==Number(plan.id)&&Number(p.source_event_id)===e.id))return "Catatan sudah digunakan untuk PS lain.";
  const target=Number(plan.actual_target_hm??plan.milestone_hm);
  // Catch-up requires genuine evidence of the higher PS, never only a reading.
  if(e.jenis==="UPDATE HM"&&!e.problem&&plan.actual_target_hm==null)return null;
  if(psFromEvent(e)!==psIntervalAt(target)||psIntervalAt(target)==null)return "Jenis pekerjaan catatan pengganti tidak sesuai kategori PS aktual.";
  return null;
}
export function correctionPreview(plans:LinkedPsEvidence[],events:EventRec[],eventId:number){
  const plan=plans.find(p=>Number(p.source_event_id)===eventId);
  const event=events.find(e=>e.id===eventId);
  if(!plan||!event)return null;
  return {plan,source:event,replacements:events.filter(e=>e.id!==eventId&&!replacementIssue(plan,e,plans)),
    canEdit:event.jenis==="UPDATE HM"&&plan.actual_target_hm==null,canDelete:event.jenis==="UPDATE HM"};
}
/** Called only with site-scoped event lock + locked PS rows. Keeps nominal, category,
 * assignment, verification and later planned/verified records unchanged. */
export async function applyEvidenceCorrection(tx:Sql,siteId:number,userId:string,plans:LinkedPsEvidence[],events:EventRec[],data:EvidenceCorrection,today:string){
  const preview=correctionPreview(plans,events,data.eventId);
  if(!preview)reject("Catatan bukan bukti PS yang masih aktif.");
  const {plan,source}=preview;
  if(Number(plan.id)!==data.psId||source.tanggal!==data.expectedDate||source.hm!==data.expectedHm||plan.actual_date!==data.expectedActualDate||Number(plan.actual_hm)!==data.expectedActualHm)
    reject("Catatan atau realisasi PS telah berubah. Tutup lalu buka kembali.");
  if(!data.confirmed||data.reason.trim().length<3)reject("Isi alasan dan konfirmasi koreksi.");
  if(plan.state==="planned"||plan.actual_date==null||plan.actual_hm==null)reject("Bukti PS tidak memiliki realisasi yang dapat dikoreksi.");
  let next:EventRec;
  if(data.mode==="replace"){
    const replacement=events.find(e=>e.id===data.replacementId&&e.id!==source.id);
    if(!replacement)reject("Pilih catatan pengganti dari unit dan site yang sama.");
    const issue=replacementIssue(plan,replacement,plans);if(issue)reject(issue);
    next=replacement;
  }else{
    if(!preview.canEdit)reject("Catatan ini harus dikoreksi dengan bukti PS yang sesuai.");
    if(data.hm==null||!Number.isSafeInteger(data.hm)||data.hm<0||data.hm>10_000_000||!data.date)reject("Isi tanggal dan angka HM yang valid.");
    if(events.some(e=>e.id!==source.id&&e.jenis==="UPDATE HM"&&e.tanggal===data.date))reject("Angka HM unit pada tanggal ini sudah dicatat. Pilih catatan pengganti.");
    next={...source,tanggal:data.date,hm:data.hm};
    if(Number(plan.milestone_hm)===0&&next.hm!==0)reject("Acuan awal 0 HM harus memiliki HM aktual 0.");
  }
  const dateError=dateIssue(next.tanggal,today);if(dateError)reject(dateError);
  const excluded=data.mode==="edit"?[source.id]:data.deleteOld?[source.id,next.id]:[next.id];
  const hmError=hmIssues(events,next.tanggal,next.hm!,excluded);if(hmError)reject(hmError);
  // All other actual PS rows (including pending) are immutable. Equal date/HM
  // may not represent two separate completed PS cycles.
  for(const neighbor of plans){
    if(Number(neighbor.id)===Number(plan.id)||neighbor.actual_date==null||neighbor.actual_hm==null)continue;
    const before=Number(neighbor.milestone_hm)<Number(plan.milestone_hm);
    if((before&&(next.tanggal<neighbor.actual_date||next.hm!<Number(neighbor.actual_hm)))||
      (!before&&(next.tanggal>neighbor.actual_date||next.hm!>Number(neighbor.actual_hm)))||
      (next.tanggal===neighbor.actual_date&&next.hm===Number(neighbor.actual_hm)))reject("Koreksi bertentangan dengan urutan realisasi PS lain.");
  }
  if(plan.actual_target_hm!=null&&!psCatchUpTargets(Number(plan.milestone_hm),next.hm!).includes(Number(plan.actual_target_hm)))reject("HM aktual tidak mencakup target PS susulan.");
  if(data.deleteOld){
    if(data.mode!=="replace"||source.jenis!=="UPDATE HM")reject("Hanya catatan HM lama yang boleh dihapus setelah penggantian bukti.");
    if((await tx`select id from part_backlogs where site_id=${siteId} and completed_event_id=${source.id}`).length)reject("Catatan lama digunakan sebagai bukti penyelesaian backlog. Tidak dapat dihapus.");
  }
  if(data.mode==="edit")await tx`update events set tanggal=${next.tanggal},hm=${next.hm} where site_id=${siteId} and id=${source.id}`;
  await tx`update ps_service_plans set source_event_id=${next.id},actual_date=${next.tanggal},actual_hm=${next.hm},updated_by=${userId},updated_at=now() where site_id=${siteId} and id=${plan.id}`;
  if(data.deleteOld)await tx`delete from events where site_id=${siteId} and id=${source.id}`;
  return {before:{plan,source},after:{source:next,actualDate:next.tanggal,actualHm:next.hm,sourceEventId:next.id,deletedOld:!!data.deleteOld,reason:data.reason}};
}
