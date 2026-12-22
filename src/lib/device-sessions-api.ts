import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { signedIn } from "@/lib/app-auth";
import { getSql, withTransaction } from "@/lib/db";

const schema=z.object({superadmin:z.number().int().min(1).max(20),admin:z.number().int().min(1).max(20),viewer_all:z.number().int().min(1).max(20),viewer:z.number().int().min(1).max(20)});
export const getDeviceLimits=createServerFn({method:"GET"}).middleware([signedIn]).handler(async({context})=>{
 const {requireSuperAdmin}=await import("@/lib/access.server");await requireSuperAdmin(context.userId);
 const sql=await getSql();const r=await sql<{value:string}>`select value from app_settings where key='session.device_limits'`;
 return r[0]?schema.parse(JSON.parse(r[0].value)):{superadmin:3,admin:2,viewer_all:2,viewer:1};
});
export const saveDeviceLimits=createServerFn({method:"POST"}).middleware([signedIn]).validator(schema).handler(async({context,data})=>{
 const {requireSuperAdmin}=await import("@/lib/access.server");await requireSuperAdmin(context.userId);
 const sql=await getSql();await sql`insert into app_settings(key,value) values ('session.device_limits',${JSON.stringify(data)}) on conflict(key) do update set value=excluded.value`;
 return {ok:true};
});
async function currentSession(userId:string){
 const {auth}=await import("@/lib/auth/server");const {getRequest}=await import("@tanstack/react-start/server");
 const s=await auth.api.getSession({headers:getRequest().headers,query:{disableCookieCache:true}});
 if(!s?.user?.id||!s.session?.id||s.user.id!==userId)throw new Error("Unauthorized");return s.session.id;
}
export const listOwnDevices=createServerFn({method:"GET"}).middleware([signedIn]).handler(async({context})=>{
 const current=await currentSession(context.userId);const sql=await getSql();
 const rows=await sql<{id:string;agent:string|null;last:string;created:string}>`select s.id,s."userAgent" as agent,s.last_interaction_at::text as last,s."createdAt"::text as created from "session" s join "user" u on u.id=s."userId" cross join session_security p where s."userId"=${context.userId} and s."expiresAt">now() and s."createdAt"+interval '24 hours'>now() and (not p.enabled or s.last_interaction_at+(case when u.global_role='superadmin' or exists(select 1 from user_sites us where us.user_id=u.id and us.role='admin') then p.admin_minutes else p.viewer_minutes end)*interval '1 minute'>now()) order by s.last_interaction_at desc`;
 return rows.map(r=>({...r,current:r.id===current}));
});
export const revokeOwnDevice=createServerFn({method:"POST"}).middleware([signedIn]).validator(z.object({id:z.string().min(1).max(200).optional()})).handler(async({context,data})=>{
 const current=await currentSession(context.userId);
 if(data.id===current)throw new Error("Gunakan tombol keluar untuk sesi ini.");
 await withTransaction(async sql=>{
 await sql`delete from "session" where "userId"=${context.userId} and id<>${current} and (${data.id??null}::text is null or id=${data.id??null})`;
 await sql`insert into audit_log(user_id,user_email,aksi,entitas,ringkasan) select id,email,'logout','autentikasi','Keluarkan sesi perangkat lain' from "user" where id=${context.userId}`;
 });return {ok:true};
});
