import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { signedIn } from "@/lib/app-auth";
import { getSql, withTransaction } from "@/lib/db";
import { requireSite, audit } from "@/lib/access.server";
import {canEditSharedIdentity} from "@/lib/employee-membership";

const siteSchema = z.object({ site: z.string().regex(/^[a-z0-9][a-z0-9-]{1,19}$/) });
const employeeSchema = siteSchema.extend({
  id: z.number().int().positive().nullable(),
  nrp: z.string().trim().min(1).max(40),
  fullName: z.string().trim().min(1).max(160),
  jobTitle: z.string().trim().max(120).default(""),
  status: z.enum(["Aktif", "Nonaktif"]),
});
const reviewSchema = siteSchema.extend({
  reviewId: z.number().int().positive(),
  employeeId: z.number().int().positive().nullable(),
  decision: z.enum(["verified", "unmatched", "ambiguous"]),
});

export const getEmployeeWorkspace = createServerFn({ method: "GET" })
  .middleware([signedIn]).validator(siteSchema)
  .handler(async ({ data, context }) => {
    const a = await requireSite(context.userId, data.site, "read");
    const sql = await getSql();
    const employees = await sql<{
      id:number; nrp:string; full_name:string; job_title:string; status:string;
      assigned_at:string; review_count:number;
    }>`select e.id,e.nrp,e.full_name,e.job_title,e.status,es.assigned_at,
      (select count(*)::int from event_mechanics em where em.employee_id=e.id and em.site_id=${a.site.id}) as review_count
      from employees e join employee_sites es on es.employee_id=e.id
      where es.site_id=${a.site.id} and es.active=true
      order by e.status, e.full_name`;
    const reviews = await sql<{
      id:number; event_id:number; raw_name:string; status:string; suggested_employee_id:number|null;
      tanggal:string; cn_unit:string; komponen:string|null; problem:string|null;
    }>`select r.id,r.event_id,r.raw_name,r.status,r.suggested_employee_id,
      e.tanggal::text,e.cn_unit,e.komponen,e.problem
      from event_mechanic_reviews r join events e on e.id=r.event_id and e.site_id=r.site_id
      where r.site_id=${a.site.id} and r.status <> 'verified'
      order by e.tanggal desc,e.id desc,r.id limit 1000`;
    return {
      employees: employees.map(e=>({id:Number(e.id),nrp:e.nrp,fullName:e.full_name,jobTitle:e.job_title,status:e.status,assignedAt:e.assigned_at,activityCount:Number(e.review_count)})),
      reviews: reviews.map(r=>({...r,id:Number(r.id),eventId:Number(r.event_id),suggestedEmployeeId:r.suggested_employee_id==null?null:Number(r.suggested_employee_id)})),
      site:{kode:a.site.kode,nama:a.site.nama}, canWrite:a.role==="superadmin"||a.role==="admin"
    };
  });

export const getMechanicChoices = createServerFn({ method: "GET" })
  .middleware([signedIn]).validator(siteSchema)
  .handler(async ({ data, context }) => {
    const a = await requireSite(context.userId,data.site,"read");
    const sql=await getSql();
    const rows=await sql<{id:number;full_name:string;nrp:string;job_title:string}>`
      select e.id,e.full_name,e.nrp,e.job_title from employees e
      join employee_sites es on es.employee_id=e.id
      where es.site_id=${a.site.id} and es.active=true and e.status='Aktif'
      order by e.full_name`;
    return rows.map(r=>({id:Number(r.id),name:r.full_name,nrp:r.nrp,jobTitle:r.job_title}));
  });

export const saveEmployee = createServerFn({ method: "POST" })
  .middleware([signedIn]).validator(employeeSchema)
  .handler(async ({ data, context }) => {
    const a=await requireSite(context.userId,data.site,"write");
    const sql=await getSql();
    const nrp=data.nrp.trim();
    const fullName=data.fullName.trim().replace(/\\s+/g," ");
    try {
      await withTransaction(async tx=>{
        let id=data.id;
        if(id==null){
          const inserted=await tx<{id:number}>`insert into employees(nrp,full_name,job_title,status)
            values(${nrp},${fullName},${data.jobTitle.trim()},${data.status}) returning id`;
          id=Number(inserted[0].id);
        } else {
          const member=await tx`select 1 from employee_sites where employee_id=${id} and site_id=${a.site.id} for update`;
          if(!member.length||!await canEditSharedIdentity(tx,a.site.id,id,context.userId,a.role))
            throw new Error("Karyawan tidak ditemukan atau identitas global memerlukan akses admin terkait.");
          const updated=await tx<{id:number}>`update employees set nrp=${nrp},full_name=${fullName},
            job_title=${data.jobTitle.trim()},status=${data.status},updated_at=now()
            where id=${id} and exists(select 1 from employee_sites es where es.employee_id=employees.id and es.site_id=${a.site.id}) returning id`;
          if(!updated.length) throw new Error("Karyawan tidak ditemukan.");
        }
        if(data.id==null)await tx`insert into employee_sites(employee_id,site_id,active,ended_at)
          values(${id},${a.site.id},true,null)
          on conflict(employee_id,site_id) do nothing`;
        await audit(tx,{viewer:a.viewer,siteId:a.site.id,aksi:data.id==null?"tambah":"ubah",entitas:"employee",entitasId:id,ringkasan:`${data.id==null?"Tambah":"Ubah"} karyawan ${nrp}`,after:{nrp,fullName,jobTitle:data.jobTitle,status:data.status}});
      });
      return {ok:true as const};
    } catch(err) {
      const msg=String(err);
      if(msg.includes("employees_nrp_normalized_uq")) return {ok:false as const,message:"NRP sudah terdaftar. Periksa data karyawan yang ada."};
      return {ok:false as const,message:err instanceof Error?err.message:"Data karyawan gagal disimpan."};
    }
  });

export const reviewLegacyMechanic = createServerFn({ method: "POST" })
  .middleware([signedIn]).validator(reviewSchema)
  .handler(async ({ data, context }) => {
    const a=await requireSite(context.userId,data.site,"write");
    const sql=await getSql();
    try {
      await withTransaction(async tx=>{
        const rows=await tx<{id:number;event_id:number;raw_name:string;status:string}>`
          select r.id,r.event_id,r.raw_name,r.status from event_mechanic_reviews r join events ev on ev.id=r.event_id and ev.site_id=r.site_id
          where r.id=${data.reviewId} and r.site_id=${a.site.id} for update of r`;
        const row=rows[0];
        if(!row) throw new Error("Baris verifikasi tidak ditemukan.");
        if(data.decision==="verified"){
          if(data.employeeId==null) throw new Error("Pilih karyawan yang sesuai.");
          const emp=await tx<{id:number;full_name:string;status:string}>`
            select e.id,e.full_name,e.status from employees e
            join employee_sites es on es.employee_id=e.id and es.site_id=${a.site.id} and es.active=true
            where e.id=${data.employeeId}`;
          if(!emp.length||emp[0].status!=="Aktif") throw new Error("Karyawan tidak aktif atau bukan anggota site ini.");
          await tx`update event_mechanic_reviews set status='verified',suggested_employee_id=${data.employeeId},
            verified_employee_id=${data.employeeId},reviewed_by=${a.viewer.id},reviewed_at=now() where id=${data.reviewId} and site_id=${a.site.id}`;
          await tx`insert into event_mechanics(event_id,employee_id,site_id,raw_name_snapshot,linked_by)
            values(${row.event_id},${data.employeeId},${a.site.id},${row.raw_name},${a.viewer.id})
            on conflict(event_id,employee_id) do update set raw_name_snapshot=excluded.raw_name_snapshot,linked_by=excluded.linked_by,linked_at=now()`;
        } else {
          await tx`update event_mechanic_reviews set status=${data.decision},suggested_employee_id=null,
            verified_employee_id=null,reviewed_by=${a.viewer.id},reviewed_at=now() where id=${data.reviewId} and site_id=${a.site.id}`;
        }
        await audit(tx,{viewer:a.viewer,siteId:a.site.id,aksi:"verifikasi",entitas:"event_mechanic",entitasId:data.reviewId,ringkasan:`Verifikasi nama mekanik: ${row.raw_name} (${data.decision})`,before:{status:row.status},after:{status:data.decision,employeeId:data.employeeId}});
      });
      return {ok:true as const};
    } catch(err) {
      return {ok:false as const,message:err instanceof Error?err.message:"Verifikasi gagal."};
    }
  });
