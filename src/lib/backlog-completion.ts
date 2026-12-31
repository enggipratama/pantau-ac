import type { Sql } from "./db";
import { lockEvents } from "./import-run";
import { backlogCompletionIssue, backlogEvidenceChronologyIssue, backlogWitaDay, isBacklogHistoricalEvidence, type BacklogHistoricalConsent } from "./backlog-rules";

export type BacklogCandidate = {
  backlogId: number; eventId: number; cn: string; component: string;
  kind: "corrective" | "preventive"; workStatus: "open" | "scheduled";
  createdAt: string; targetDate: string | null; eventDate: string; eventHm: number | null; historicalEvidence: boolean;
  problem: string; pic: string; qtyNeeded:number;qtyReceived:number;unitName:string;
};

type EvidenceRow = {
  id: number; cn_unit: string; component_name: string; work_status: string;
  completed_event_id: number | null; qty_needed:number;qty_received:number;unit_name:string; [key: string]: unknown;
};

/** Only return active same-site matches for the exact replacement events received from Catat. */
export async function replacementBacklogCandidates(tx: Sql, siteId: number, eventIds: number[]): Promise<BacklogCandidate[]> {
  if (!eventIds.length) return [];
  const rows = await tx<{backlog_id:number;event_id:number;cn_unit:string;component_name:string;kind:BacklogCandidate["kind"];work_status:BacklogCandidate["workStatus"];created_at:string;target_date:string|null;tanggal:string;hm:number|null;problem:string;pic:string;qty_needed:number;qty_received:number;unit_name:string}>`
    select b.id as backlog_id, e.id as event_id, b.cn_unit, b.component_name, b.kind, b.work_status,
      b.created_at, b.target_date, e.tanggal, e.hm, b.problem, b.pic,b.qty_needed,b.qty_received,b.unit_name
    from events e join part_backlogs b on b.site_id=e.site_id and b.cn_unit=e.cn_unit and b.component_name=e.komponen
    where e.site_id=${siteId} and b.site_id=${siteId} and e.id=any(${eventIds}::int[]) and e.jenis='GANTI KOMPONEN'
      and b.work_status in ('open','scheduled')
      and not exists(select 1 from part_backlogs used where used.site_id=${siteId} and used.completed_event_id=e.id)
    order by e.id, b.created_at, b.id`;
  return rows.map(r=>({ backlogId:Number(r.backlog_id),eventId:Number(r.event_id),cn:r.cn_unit,component:r.component_name,
    kind:r.kind,workStatus:r.work_status,createdAt:new Date(r.created_at).toISOString(),targetDate:r.target_date,
    eventDate:r.tanggal,eventHm:r.hm==null?null:Number(r.hm),historicalEvidence:isBacklogHistoricalEvidence(r.tanggal,backlogWitaDay(r.created_at)),problem:r.problem,pic:r.pic,qtyNeeded:Number(r.qty_needed),qtyReceived:Number(r.qty_received),unitName:r.unit_name }));
}

type HistoricalException = { reason: string; eventDate: string; creationDay: string };
type BacklogEvidenceReview =
  | { ok: false; message: string }
  | { ok: true; historicalException?: HistoricalException };

/** Both closure paths serialize with event edits/deletes via lockEvents and must
 * take chronology from the DB, not from a client-provided date or checkbox alone.
 */
export async function reviewBacklogEvidence(tx:Sql,siteId:number,id:number,cn:string,component:string,eventId:number,consent?:BacklogHistoricalConsent):Promise<BacklogEvidenceReview> {
  const [match]=await tx<{event_date:string;creation_day:string}>`select e.tanggal::text as event_date,(b.created_at at time zone 'Asia/Makassar')::date::text as creation_day
    from events e join part_backlogs b on b.site_id=e.site_id and b.cn_unit=e.cn_unit and b.component_name=e.komponen
    where e.site_id=${siteId} and b.site_id=${siteId} and b.id=${id} and e.id=${eventId}
    and e.jenis='GANTI KOMPONEN' and e.cn_unit=${cn} and e.komponen=${component}`;
  if (!match) return {ok:false,message:"Catatan penggantian tidak sesuai unit atau part backlog."};
  const taken=await tx`select 1 from part_backlogs where site_id=${siteId} and completed_event_id=${eventId} and id<>${id}`;
  if (taken.length) return {ok:false,message:"Catatan penggantian sudah digunakan untuk menutup backlog lain."};
  const issue=backlogEvidenceChronologyIssue(match.event_date,match.creation_day,consent);
  if(issue)return {ok:false,message:issue};
  const historicalException=isBacklogHistoricalEvidence(match.event_date,match.creation_day)
    ? {reason:consent!.reason!.trim(),eventDate:match.event_date,creationDay:match.creation_day}:undefined;
  return {ok:true,...(historicalException?{historicalException}:{})};
}

/** Keep the plain issue check available for callers that only need validation. */
export async function backlogEvidenceIssue(tx:Sql,siteId:number,id:number,cn:string,component:string,eventId:number,consent?:BacklogHistoricalConsent) {
  const review=await reviewBacklogEvidence(tx,siteId,id,cn,component,eventId,consent);
  return review.ok?null:review.message;
}

/** A date edit must never invalidate a closed backlog's evidence or silently
 * change the date for an historical exception. Leave unchanged legacy dates alone.
 * Reopen and explicitly reclose if the corrected date predates creation.
 */
export async function linkedBacklogDateIssue(tx:Sql,siteId:number,eventId:number,previousDate:string,nextDate:string):Promise<string|null>{
  if(previousDate===nextDate)return null;
  const links=await tx<{id:number;creation_day:string}>`select id,(created_at at time zone 'Asia/Makassar')::date::text as creation_day
    from part_backlogs where site_id=${siteId} and completed_event_id=${eventId}`;
  const bad=links.find(row=>backlogEvidenceChronologyIssue(nextDate,row.creation_day));
  return bad?`Tanggal ganti tidak dapat mendahului backlog #${bad.id} dibuat. Batalkan penyelesaian backlog, ubah catatan, lalu tutup kembali dengan bukti yang tepat.`:null;
}

export function historicalExceptionDetail(exception:HistoricalException):string {
  return `Pengecualian historis: ganti ${exception.eventDate}, backlog dibuat ${exception.creationDay} (WITA). Alasan: ${exception.reason}`;
}

/** Explicit Catat follow-up. Caller owns the transaction and site authorization. No procurement/quantity edits. */
export async function completeBacklogFromEvent(tx:Sql,siteId:number,id:number,eventId:number,actorId:string,completionReason="",consent?:BacklogHistoricalConsent) {
  await lockEvents(tx,siteId);
  const [before]=await tx<EvidenceRow>`select * from part_backlogs where site_id=${siteId} and id=${id} for update`;
  if (!before) return {ok:false as const,message:"Backlog tidak ditemukan di site ini."};
  if (before.work_status==="done" && Number(before.completed_event_id)===eventId) return {ok:true as const,alreadyCompleted:true as const};
  if (before.work_status!=="open" && before.work_status!=="scheduled") return {ok:false as const,message:"Backlog sudah ditutup atau dibatalkan."};
  const review=await reviewBacklogEvidence(tx,siteId,id,before.cn_unit,before.component_name,eventId,consent);
  if (!review.ok) return {ok:false as const,message:review.message};
  const reason=completionReason.trim();
  const quantityIssue=backlogCompletionIssue(Number(before.qty_needed),Number(before.qty_received),reason);
  if(quantityIssue) return {ok:false as const,message:quantityIssue};
  const after={...before,work_status:"done",completed_event_id:eventId,updated_by:actorId,...(reason?{completionReason:reason}:{}),...(review.historicalException?{historicalException:review.historicalException}:{})};
  await tx`update part_backlogs set work_status='done',completed_event_id=${eventId},updated_by=${actorId},updated_at=now()
    where site_id=${siteId} and id=${id}`;
  await tx`insert into backlog_updates (site_id,backlog_id,action,detail,before_data,after_data,actor_id)
    values (${siteId},${id},'selesai',${"Ditutup dari Catat · bukti #"+eventId+(reason?" · Alasan penyelesaian: "+reason:"")+(review.historicalException?" · "+historicalExceptionDetail(review.historicalException):"")},${JSON.stringify(before)}::jsonb,${JSON.stringify(after)}::jsonb,${actorId})`;
  return {ok:true as const,alreadyCompleted:false as const,before,after};
}
