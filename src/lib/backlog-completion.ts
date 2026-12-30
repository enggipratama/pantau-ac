import type { Sql } from "./db";
import { lockEvents } from "./import-run";
import { backlogCompletionIssue } from "./backlog-rules";

export type BacklogCandidate = {
  backlogId: number; eventId: number; cn: string; component: string;
  kind: "corrective" | "preventive"; workStatus: "open" | "scheduled";
  createdAt: string; targetDate: string | null; eventDate: string; eventHm: number | null;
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
    eventDate:r.tanggal,eventHm:r.hm==null?null:Number(r.hm),problem:r.problem,pic:r.pic,qtyNeeded:Number(r.qty_needed),qtyReceived:Number(r.qty_received),unitName:r.unit_name }));
}

/** Both closure paths must serialize with event edits/deletes via lockEvents before calling this helper. */
export async function backlogEvidenceIssue(tx:Sql,siteId:number,id:number,cn:string,component:string,eventId:number) {
  const match=await tx`select 1 from events where site_id=${siteId} and id=${eventId}
    and jenis='GANTI KOMPONEN' and cn_unit=${cn} and komponen=${component}`;
  if (!match.length) return "Catatan penggantian tidak sesuai unit atau part backlog.";
  const taken=await tx`select 1 from part_backlogs where site_id=${siteId} and completed_event_id=${eventId} and id<>${id}`;
  if (taken.length) return "Catatan penggantian sudah digunakan untuk menutup backlog lain.";
  return null;
}

/** Explicit Catat follow-up. Caller owns the transaction and site authorization. No procurement/quantity edits. */
export async function completeBacklogFromEvent(tx:Sql,siteId:number,id:number,eventId:number,actorId:string,completionReason="") {
  await lockEvents(tx,siteId);
  const [before]=await tx<EvidenceRow>`select * from part_backlogs where site_id=${siteId} and id=${id} for update`;
  if (!before) return {ok:false as const,message:"Backlog tidak ditemukan di site ini."};
  if (before.work_status==="done" && Number(before.completed_event_id)===eventId) return {ok:true as const,alreadyCompleted:true as const};
  if (before.work_status!=="open" && before.work_status!=="scheduled") return {ok:false as const,message:"Backlog sudah ditutup atau dibatalkan."};
  const issue=await backlogEvidenceIssue(tx,siteId,id,before.cn_unit,before.component_name,eventId);
  if (issue) return {ok:false as const,message:issue};
  const reason=completionReason.trim();
  const quantityIssue=backlogCompletionIssue(Number(before.qty_needed),Number(before.qty_received),reason);
  if(quantityIssue) return {ok:false as const,message:quantityIssue};
  const after={...before,work_status:"done",completed_event_id:eventId,updated_by:actorId,...(reason?{completionReason:reason}:{})};
  await tx`update part_backlogs set work_status='done',completed_event_id=${eventId},updated_by=${actorId},updated_at=now()
    where site_id=${siteId} and id=${id}`;
  await tx`insert into backlog_updates (site_id,backlog_id,action,detail,before_data,after_data,actor_id)
    values (${siteId},${id},'selesai',${"Ditutup dari Catat · bukti #"+eventId+(reason?" · Alasan penyelesaian: "+reason:"")},${JSON.stringify(before)}::jsonb,${JSON.stringify(after)}::jsonb,${actorId})`;
  return {ok:true as const,alreadyCompleted:false as const,before,after};
}
