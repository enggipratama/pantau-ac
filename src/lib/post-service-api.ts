import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { signedIn } from "@/lib/app-auth";
import { requireSite, audit } from "@/lib/access.server";
import { getSql, withTransaction, type Sql } from "@/lib/db";
import { siteKode } from "@/lib/schemas";
import { lockEvents, mapEvent, type EventRow } from "@/lib/import-run";
import { todayInWita } from "@/lib/engine";
import { attachWorkCategories, readWorkTaxonomy } from "@/lib/work-category-store";
import { buildLifetimeIntervals, isScheduledEarly, lifetimeEvidence, lifetimeSignature, type PostServiceReview, type LifetimeEvidence } from "@/lib/post-service";

type DbReview={id:number;cn_unit:string;replacement_event_id:number;evidence:LifetimeEvidence;state:PostServiceReview["state"];outcome:PostServiceReview["outcome"];
  cause:string;action:string;verification:string;reason:string;revision:number;closed_date:string|null;updated_at:string};
function mapReview(r:DbReview):PostServiceReview{
  return {id:Number(r.id),cn:r.cn_unit,replacementId:Number(r.replacement_event_id),evidence:r.evidence,state:r.state,outcome:r.outcome,cause:r.cause,action:r.action,
    verification:r.verification,reason:r.reason,revision:Number(r.revision),closedDate:r.closed_date,updatedAt:new Date(r.updated_at).toISOString()};
}
class Reject extends Error{}
const fail=(message:string)=>({ok:false as const,message});
const id=z.number().int().positive();
const cn=z.string().trim().min(1).max(40);
const form=z.object({site:siteKode,cn,replacementId:id,id:id.nullable(),revision:id.nullable(),evidence:z.string().max(10000),refreshEvidence:z.boolean(),
  state:z.enum(["open","done","cancelled"]),outcome:z.enum(["planned","failure","other"]).nullable(),
  cause:z.string().trim().max(1500),action:z.string().trim().max(1500),verification:z.string().trim().max(1500),reason:z.string().trim().max(500)});
async function available(sql:Sql){
  return Boolean((await sql<{name:string|null}>`select to_regclass('public.post_service_reviews')::text as name`)[0]?.name);
}
export const getPostServiceWorkspace=createServerFn({method:"GET"}).middleware([signedIn]).validator(z.object({site:siteKode,cn:cn.optional()})).handler(async({data,context})=>{
  const {setResponseHeader}=await import("@tanstack/react-start/server");
  setResponseHeader("Cache-Control","private, no-store");
  const a=await requireSite(context.userId,data.site,"read"),sql=await getSql();
  if(!await available(sql))return {siteCode:a.site.kode,available:false,reviews:[] as PostServiceReview[]};
  const rows=await sql<DbReview>`select * from post_service_reviews where site_id=${a.site.id} and (${data.cn??null}::text is null or cn_unit=${data.cn??null}) order by id desc`;
  return {siteCode:a.site.kode,available:true,reviews:rows.map(mapReview)};
});
export const savePostService=createServerFn({method:"POST"}).middleware([signedIn]).validator(form).handler(async({data,context})=>{
  const a=await requireSite(context.userId,data.site,"write");const today=todayInWita();
  if(data.state==="done"&&(!data.outcome||!data.cause||!data.action||!data.verification))return fail("Isi hasil evaluasi, penyebab, tindakan, dan verifikasi.");
  if(data.state==="cancelled"&&data.reason.length<3)return fail("Isi alasan pembatalan.");
  try{return await withTransaction(async tx=>{
    if(!await available(tx))throw new Reject("Evaluasi belum tersedia pada database aktif.");
    await lockEvents(tx,a.site.id);
    const unit=await tx<{status:string}>`select status from units where site_id=${a.site.id} and cn_unit=${data.cn} for update`;
    if(!unit.length)throw new Reject("Unit tidak terdaftar pada site ini.");
    const old=(await tx<DbReview>`select * from post_service_reviews where site_id=${a.site.id} and cn_unit=${data.cn} and replacement_event_id=${data.replacementId} for update`)[0];
    if(data.id==null&&old)throw new Reject("Evaluasi sudah ada. Muat ulang riwayat.");
    if(data.id!=null&&(!old||Number(old.id)!==data.id||Number(old.revision)!==data.revision))throw new Reject("Evaluasi telah berubah. Muat ulang.");
    if(!old&&data.state!=="open")throw new Reject("Buat evaluasi terlebih dahulu.");
    if(old&&old.state!=="open"&&data.state!=="open")throw new Reject("Buka kembali evaluasi terlebih dahulu.");
    if(old&&old.state!=="open"&&data.state==="open"&&data.reason.length<3)throw new Reject("Isi alasan buka kembali.");
    const events=await tx<EventRow>`select id,jenis,cn_unit,tanggal,hm,komponen,problem from events where site_id=${a.site.id} and cn_unit=${data.cn}`;
    // Lock target rows against concurrent master updates. Do not infer a historical target.
    const components=await tx<{nama:string;spo_hm:number}>`select nama,spo_hm from components where site_id=${a.site.id} for share`;
    const interval=buildLifetimeIntervals(attachWorkCategories(events.map(mapEvent),await readWorkTaxonomy(tx,a.site.id)),components.map(c=>({nama:c.nama,spoHm:Number(c.spo_hm)})),today).find(i=>i.replaced.id===data.replacementId);
    if(!old&&isScheduledEarly(interval))throw new Reject("Penggantian terjadwal tidak memerlukan evaluasi kerusakan dini.");
    const fresh=lifetimeEvidence(interval);
    let evidence=old?.evidence;
    if(!old||data.refreshEvidence){
      if(!fresh||lifetimeSignature(fresh)!==data.evidence)throw new Reject("Riwayat atau target HM berubah. Muat ulang evaluasi.");
      evidence=fresh;
    }
    if(!evidence)throw new Reject("Data umur pakai belum tersedia.");
    if(data.state==="done"&&(!fresh||lifetimeSignature(fresh)!==lifetimeSignature(evidence)))throw new Reject("Bukti umur pakai berubah. Perbarui bukti atau batalkan evaluasi.");
    const closedDate=data.state==="open"?null:today;
    const reason=data.reason||old?.reason||"";
    if(old)await tx`update post_service_reviews set evidence=${JSON.stringify(evidence)}::jsonb,state=${data.state},outcome=${data.outcome},cause=${data.cause},action=${data.action},
      verification=${data.verification},reason=${reason},closed_date=${closedDate},revision=revision+1,updated_by=${context.userId},updated_at=now()
      where site_id=${a.site.id} and id=${old.id}`;
    else await tx`insert into post_service_reviews(site_id,cn_unit,replacement_event_id,evidence,state,outcome,cause,action,verification,reason,created_by,updated_by)
      values(${a.site.id},${data.cn},${data.replacementId},${JSON.stringify(evidence)}::jsonb,'open',${data.outcome},${data.cause},${data.action},${data.verification},${reason},${context.userId},${context.userId})`;
    await audit(tx,{viewer:a.viewer,siteId:a.site.id,aksi:old?"ubah":"tambah",entitas:"pasca_service",entitasId:old?.id??data.replacementId,
      ringkasan:`Evaluasi part ${data.cn} · ${evidence.component} · ${data.state}`,before:old,after:{...data,evidence,closedDate,reason}});
    return {ok:true as const};
  });}catch(err){return err instanceof Reject?fail(err.message):fail("Gagal menyimpan evaluasi. Silakan ulangi.");}
});
