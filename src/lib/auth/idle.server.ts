import { withTransaction } from "@/lib/db";
export async function checkIdleSession(sessionId:string,userId:string,touch=false) {
 return withTransaction(async sql=>{
  const rows=await sql<{deadline:number;nowMs:number;warning:number;enabled:boolean;email:string;reason:string}>`
   select extract(epoch from least(s."createdAt"+interval '24 hours',
     case when p.enabled then s.last_interaction_at + (case when u.global_role='superadmin' or exists(select 1 from user_sites us where us.user_id=u.id and us.role='admin') then p.admin_minutes else p.viewer_minutes end)*interval '1 minute' else s."createdAt"+interval '24 hours' end))*1000 as deadline,
     extract(epoch from now())*1000 as "nowMs",p.warning_minutes as warning,p.enabled,u.email,
     case when s."createdAt"+interval '24 hours'<=now() then 'Batas maksimum sesi' else 'Tidak ada aktivitas' end as reason
   from "session" s join "user" u on u.id=s."userId" cross join session_security p
   where s.id=${sessionId} and u.id=${userId} and p.id=1 and u.aktif and s."expiresAt">now() for update of s`;
  const r=rows[0]; if(!r)return {active:false,remainingMs:0,warningMs:0};
  if(Number(r.deadline)<=Number(r.nowMs)){
   await sql`delete from "session" where id=${sessionId} and "userId"=${userId}`;
   await sql`insert into audit_log(user_id,user_email,aksi,entitas,ringkasan) values(${userId},${r.email},'auto_logout','autentikasi',${r.reason})`;
   return {active:false,remainingMs:0,warningMs:0};
  }
  if(touch && r.enabled){
   await sql`update "session" set last_interaction_at=now() where id=${sessionId}`;
   const next=await sql<{remaining:number}>`select extract(epoch from least(s."createdAt"+interval '24 hours',s.last_interaction_at+(case when u.global_role='superadmin' or exists(select 1 from user_sites us where us.user_id=u.id and us.role='admin') then p.admin_minutes else p.viewer_minutes end)*interval '1 minute')-now())*1000 as remaining from "session" s join "user" u on u.id=s."userId" cross join session_security p where s.id=${sessionId} and p.id=1`;
   return {active:true,remainingMs:Number(next[0]?.remaining??0),warningMs:r.warning*60000};
  }
  return {active:true,remainingMs:Number(r.deadline)-Number(r.nowMs),warningMs:r.warning*60000};
 });
}
