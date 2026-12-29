import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { signedIn } from "@/lib/app-auth";
import { requireSite, audit } from "@/lib/access.server";
import { getSql, withTransaction, type Sql } from "@/lib/db";
import { siteKode } from "@/lib/schemas";
import { lockEvents, mapEvent, type EventRow } from "@/lib/import-run";
import { isRealIsoDate, todayInWita } from "@/lib/engine";
import { attachWorkCategories, readWorkTaxonomy } from "@/lib/work-category-store";
import { repeatHistory, flattenEvidence, evidenceSignature, type PicaCase, type BreakdownEvidence } from "@/lib/repeat-breakdown";

type DbCase={id:number;cn_unit:string;anchor_date:string;evidence:BreakdownEvidence[];state:PicaCase["state"];root_cause:string;action:string;
  pic:string;target_date:string|null;verification:string;reason:string;revision:number;closed_date:string|null;updated_at:string};
function mapCase(r:DbCase):PicaCase {
  return {id:Number(r.id),cn:r.cn_unit,anchor:r.anchor_date,evidence:r.evidence,state:r.state,rootCause:r.root_cause,action:r.action,
    pic:r.pic,targetDate:r.target_date,verification:r.verification,reason:r.reason,revision:Number(r.revision),closedDate:r.closed_date,updatedAt:new Date(r.updated_at).toISOString()};
}
class Reject extends Error {}
const fail=(message:string)=>({ok:false as const,message});
const errorResult=(err:unknown)=>err instanceof Reject?fail(err.message):fail("Gagal menyimpan PICA. Silakan ulangi.");
const scope=z.object({site:siteKode,cn:z.string().trim().min(1).max(40)});
const form=scope.extend({
  anchor:z.string().max(10),id:z.number().int().positive().nullable(),revision:z.number().int().positive().nullable(),
  evidence:z.string().max(200000),rootCause:z.string().trim().max(1500),action:z.string().trim().max(1500),
  pic:z.string().trim().max(120),targetDate:z.string().max(10).nullable(),verification:z.string().trim().max(1500),
  state:z.enum(["open","done","cancelled"]),reason:z.string().trim().max(500),refreshEvidence:z.boolean(),
});
async function available(sql:Sql){
  return Boolean((await sql<{name:string|null}>`select to_regclass('public.pica_cases')::text as name`)[0]?.name);
}
export const getPicaWorkspace=createServerFn({method:"GET"}).middleware([signedIn]).validator(z.object({site:siteKode,cn:z.string().trim().min(1).max(40).optional()})).handler(async({data,context})=>{
  const {setResponseHeader}=await import("@tanstack/react-start/server");
  setResponseHeader("Cache-Control","private, no-store");
  const a=await requireSite(context.userId,data.site,"read");const sql=await getSql();
  if(!await available(sql))return {siteCode:a.site.kode,available:false,cases:[] as PicaCase[]};
  const rows=await sql<DbCase>`select * from pica_cases where site_id=${a.site.id} and (${data.cn??null}::text is null or cn_unit=${data.cn??null})
    order by anchor_date desc,id desc`;
  return {siteCode:a.site.kode,available:true,cases:rows.map(mapCase)};
});
export const savePica=createServerFn({method:"POST"}).middleware([signedIn]).validator(form).handler(async({data,context})=>{
  const a=await requireSite(context.userId,data.site,"write");
  const today=todayInWita();
  if(!isRealIsoDate(data.anchor)||data.anchor>today)return fail("Tanggal breakdown tidak valid.");
  if(data.targetDate&&!isRealIsoDate(data.targetDate))return fail("Tanggal target tidak valid.");
  if(data.state==="done"&&(!data.rootCause||!data.action||!data.verification))return fail("Isi akar masalah, tindakan, dan hasil verifikasi sebelum menutup PICA.");
  if(data.state==="cancelled"&&data.reason.length<3)return fail("Isi alasan pembatalan.");
  try{return await withTransaction(async tx=>{
    if(!await available(tx))throw new Reject("PICA belum tersedia pada database aktif.");
    await lockEvents(tx,a.site.id);
    const unit=await tx<{status:string}>`select status from units where site_id=${a.site.id} and cn_unit=${data.cn} for update`;
    if(!unit.length)throw new Reject("Unit tidak terdaftar pada site ini.");
    const old=(await tx<DbCase>`select * from pica_cases where site_id=${a.site.id} and cn_unit=${data.cn} and anchor_date=${data.anchor} for update`)[0];
    if(data.id==null&&old)throw new Reject("PICA tanggal ini sudah ada. Muat ulang riwayat.");
    if(data.id!=null&&(!old||Number(old.id)!==data.id||Number(old.revision)!==data.revision))throw new Reject("PICA telah berubah. Muat ulang sebelum menyimpan.");
    if(!old&&(unit[0].status!=="Aktif"||data.state!=="open"))throw new Reject("PICA baru hanya dapat dibuat untuk unit aktif dengan status terbuka.");
    if(old?.state!==undefined&&old.state!=="open"&&data.state!=="open")throw new Reject("Buka kembali PICA terlebih dahulu untuk mengubahnya.");
    if(old&&old.state!=="open"&&data.state==="open"&&data.reason.length<3)throw new Reject("Isi alasan buka kembali.");
    const rows=await tx<EventRow>`select id,jenis,cn_unit,tanggal,hm,komponen,problem from events where site_id=${a.site.id} and cn_unit=${data.cn}`;
    const candidate=repeatHistory(attachWorkCategories(rows.map(mapEvent),await readWorkTaxonomy(tx,a.site.id)),today).find(r=>r.anchor===data.anchor);
    const fresh=candidate?flattenEvidence(candidate):null;
    let evidence=old?.evidence;
    if(!old||data.refreshEvidence) {
      if(!fresh||evidenceSignature(fresh)!==data.evidence)throw new Reject("Riwayat breakdown berubah atau tidak lagi berulang. Muat ulang.");
      evidence=fresh;
    }
    if(!evidence)throw new Reject("Bukti breakdown belum tersedia.");
    // A corrected source cannot silently close the investigation as verified.
    if(data.state==="done"&&(!fresh||evidenceSignature(fresh)!==evidenceSignature(evidence)))throw new Reject("Bukti breakdown berubah. Perbarui bukti atau batalkan PICA.");
    const closeDate=data.state==="open"?null:today;
    const reason=data.reason||old?.reason||"";
    const after={...data,evidence,closedDate:closeDate,reason};
    if(old)await tx`update pica_cases set evidence=${JSON.stringify(evidence)}::jsonb,state=${data.state},root_cause=${data.rootCause},action=${data.action},
      pic=${data.pic},target_date=${data.targetDate},verification=${data.verification},reason=${reason},closed_date=${closeDate},
      revision=revision+1,updated_by=${context.userId},updated_at=now() where site_id=${a.site.id} and id=${old.id}`;
    else await tx`insert into pica_cases(site_id,cn_unit,anchor_date,evidence,state,root_cause,action,pic,target_date,verification,reason,created_by,updated_by)
      values(${a.site.id},${data.cn},${data.anchor},${JSON.stringify(evidence)}::jsonb,'open',${data.rootCause},${data.action},${data.pic},${data.targetDate},${data.verification},${reason},${context.userId},${context.userId})`;
    await audit(tx,{viewer:a.viewer,siteId:a.site.id,aksi:old?"ubah":"tambah",entitas:"pica",entitasId:old?.id??data.cn,ringkasan:`PICA ${data.cn} · ${data.anchor} · ${data.state}`,before:old,after});
    return {ok:true as const};
  });}catch(err){return errorResult(err);}
});
