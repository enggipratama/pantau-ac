import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { signedIn } from "@/lib/app-auth";
import { requireSite, audit } from "@/lib/access.server";
import { withTransaction } from "@/lib/db";
import { siteKode } from "@/lib/schemas";
import { lockEvents } from "@/lib/import-run";
import { readWorkTaxonomy } from "@/lib/work-category-store";
import { isBuiltinWorkCategory, workCategoryKey } from "@/lib/work-category";
class Reject extends Error{}
const fail=(message:string)=>({ok:false as const,message});
const errorResult=(err:unknown)=>err instanceof Reject?fail(err.message):fail("Kategori pekerjaan gagal disimpan. Silakan ulangi.");
export const saveWorkCategory=createServerFn({method:"POST"}).middleware([signedIn]).validator(z.object({
  site:siteKode,code:z.string().max(80).nullable(),label:z.string().trim().min(1).max(80),behavior:z.enum(["scheduled","breakdown"]),
})).handler(async({data,context})=>{
  const a=await requireSite(context.userId,data.site,"write");
  if(data.code&&isBuiltinWorkCategory(data.code))return fail("Kategori bawaan tidak dapat diubah.");
  const label=data.label.trim().replace(/\s+/g," ");
  try{return await withTransaction(async tx=>{
    await lockEvents(tx,a.site.id);
    const t=await readWorkTaxonomy(tx,a.site.id,true);
    if(!t.available)throw new Reject("Kategori pekerjaan belum tersedia di database aktif.");
    const before=data.code?t.categories.find(c=>c.code===data.code):undefined;
    if(data.code&&(!before||before.builtin))throw new Reject("Kategori tambahan tidak ditemukan.");
    if(t.categories.some(c=>c.code!==data.code&&workCategoryKey(c.label)===workCategoryKey(label)))throw new Reject("Nama kategori sudah digunakan.");
    const code=data.code??"custom-"+(await import("node:crypto")).randomUUID();
    if(before)await tx`update work_categories set nama=${label},behavior=${data.behavior},updated_at=now() where site_id=${a.site.id} and code=${code}`;
    else await tx`insert into work_categories(site_id,code,nama,behavior) values(${a.site.id},${code},${label},${data.behavior})`;
    await audit(tx,{viewer:a.viewer,siteId:a.site.id,aksi:before?"ubah":"tambah",entitas:"kategori_pekerjaan",entitasId:code,ringkasan:"Kategori pekerjaan "+label,before,after:{code,label,behavior:data.behavior}});
    return {ok:true as const,code};
  });}catch(err){return errorResult(err);}
});
export const deleteWorkCategory=createServerFn({method:"POST"}).middleware([signedIn]).validator(z.object({site:siteKode,code:z.string().max(80)})).handler(async({data,context})=>{
  const a=await requireSite(context.userId,data.site,"write");
  if(isBuiltinWorkCategory(data.code))return fail("Kategori bawaan tidak dapat dihapus.");
  try{return await withTransaction(async tx=>{
    await lockEvents(tx,a.site.id);
    const t=await readWorkTaxonomy(tx,a.site.id,true);
    if(!t.available)throw new Reject("Kategori pekerjaan belum tersedia di database aktif.");
    const old=t.categories.find(c=>c.code===data.code&&!c.builtin);
    if(!old)throw new Reject("Kategori tambahan tidak ditemukan.");
    if(t.problems.some(p=>p.workCategoryCode===data.code))throw new Reject("Kategori masih dipakai jenis pekerjaan. Pindahkan kategorinya terlebih dahulu.");
    await tx`delete from work_categories where site_id=${a.site.id} and code=${data.code}`;
    await audit(tx,{viewer:a.viewer,siteId:a.site.id,aksi:"hapus",entitas:"kategori_pekerjaan",entitasId:data.code,ringkasan:"Hapus kategori "+old.label,before:old});
    return {ok:true as const};
  });}catch(err){return errorResult(err);}
});
