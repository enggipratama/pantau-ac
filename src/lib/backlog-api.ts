import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { signedIn } from "@/lib/app-auth";
import { getSql, withTransaction } from "@/lib/db";
import { siteKode } from "@/lib/schemas";
import { backlogDeleteConfirmed, backlogCreateIssue, backlogProgressIssue, backlogWitaDay } from "@/lib/backlog-rules";
import { reviewBacklogEvidence, completeBacklogFromEvent, replacementBacklogCandidates, historicalExceptionDetail } from "@/lib/backlog-completion";
import { lockEvents } from "@/lib/import-run";
import { isRealIsoDate } from "@/lib/engine";

const date = z.string().max(10).nullable();
const cleaned = (v: string) => v.trim();
const kind = z.enum(["corrective", "preventive"]);
const priority = z.enum(["normal", "high", "critical"]);
const procurement = z.enum(["new", "requested", "ordered", "shipping", "partial", "available"]);
const work = z.enum(["open", "scheduled", "done", "cancelled"]);
const id = z.number().int().positive();
const createSchema = z.object({
  site: siteKode, cn: z.string().min(1).max(40), component: z.string().min(1).max(120),
  kind, problem: z.string().max(500), note: z.string().max(1500),
  qtyNeeded: z.number().int().min(1).max(100000), unitName: z.string().min(1).max(20),
  priority, targetDate: date, requiredDate: date, pic: z.string().max(120),
});
const editSchema = z.object({
  site: siteKode, id, procurementStatus: procurement, workStatus: work,
  priority, targetDate: date, etaDate: date, requestNumber: z.string().max(100),
  poNumber: z.string().max(100), pic: z.string().max(120), note: z.string().max(1500),
  receivedDelta: z.number().int().min(0).max(100000),
  receiptNote: z.string().max(400), eventId: id.nullable(), completionReason:z.string().max(500).optional(),
  historicalConfirmed:z.boolean().optional(),historicalReason:z.string().max(500).optional(),
});
type RecordRow = {
  id: number; cn_unit: string; component_name: string; kind: string; problem: string;
  note: string; qty_needed: number; qty_received: number; unit_name: string; priority: string;
  procurement_status: string; work_status: string; required_date: string | null;
  target_date: string | null; eta_date: string | null; request_number: string;
  po_number: string; pic: string; completed_event_id: number | null;
  created_at: string; updated_at: string; eq_model?: string; section?: string;
};
type HistoryRow = { id: number; backlog_id: number; action: string; detail: string; created_at: string; actor_name: string | null };
const normalize = (r: RecordRow) => ({
  id: Number(r.id), cn: r.cn_unit, component: r.component_name,
  kind: r.kind as z.infer<typeof kind>, problem: r.problem, note: r.note,
  qtyNeeded: Number(r.qty_needed), qtyReceived: Number(r.qty_received), unitName: r.unit_name,
  priority: r.priority as z.infer<typeof priority>,
  procurementStatus: r.procurement_status as z.infer<typeof procurement>,
  workStatus: r.work_status as z.infer<typeof work>,
  requiredDate: r.required_date, targetDate: r.target_date, etaDate: r.eta_date,
  requestNumber: r.request_number, poNumber: r.po_number, pic: r.pic,
  eventId: r.completed_event_id == null ? null : Number(r.completed_event_id),
  createdAt: new Date(r.created_at).toISOString(), updatedAt: new Date(r.updated_at).toISOString(),
  model: r.eq_model ?? "", section: r.section ?? "",
});
const fail = (message: string) => ({ ok: false as const, message });
function validDate(value: string | null) {
  return value === null || isRealIsoDate(value);
}
async function authorize(userId: string, site: string, level: "read" | "write") {
  const { requireSite } = await import("@/lib/access.server");
  return requireSite(userId, site, level);
}
export const listBacklogs = createServerFn({ method: "GET" })
  .middleware([signedIn])
  .validator(z.object({ site: siteKode }))
  .handler(async ({ data, context }) => {
    const {setResponseHeader}=await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control","private, no-store");
    const access = await authorize(context.userId, data.site, "read");
    const sql = await getSql();
    const [items, updates] = await Promise.all([
      sql<RecordRow>`select b.*, u.eq_model, u.section from part_backlogs b
        join units u on u.site_id = b.site_id and u.cn_unit = b.cn_unit
        where b.site_id = ${access.site.id} order by
        case b.work_status when 'open' then 0 when 'scheduled' then 1 else 2 end,
        b.created_at desc, b.id desc`,
      sql<HistoryRow>`select h.id, h.backlog_id, h.action, h.detail, h.created_at, u.name as actor_name
        from backlog_updates h join part_backlogs b on b.id=h.backlog_id and b.site_id=h.site_id
        left join "user" u on u.id = h.actor_id
        where h.site_id = ${access.site.id} order by h.created_at desc, h.id desc limit 2500`,
    ]);
    return {
      siteCode: access.site.kode,
      items: items.map(normalize),
      updates: updates.map((h) => ({ id: Number(h.id), backlogId: Number(h.backlog_id),
        action: h.action, detail: h.detail, at: new Date(h.created_at).toISOString(), actor: h.actor_name || "Pengguna" })),
    };
  });
export const createBacklog = createServerFn({ method: "POST" })
  .middleware([signedIn]).validator(createSchema)
  .handler(async ({ data, context }) => {
    const a = await authorize(context.userId, data.site, "write");
    if (![data.targetDate, data.requiredDate].every(validDate)) return fail("Tanggal tidak valid.");
    const cn = cleaned(data.cn).toUpperCase(), component = cleaned(data.component);
    if (!cn || !component) return fail("Unit dan part wajib diisi.");
    try {
      const result = await withTransaction(async (tx) => {
        // Transaction time matches the DB default created_at even at local midnight.
        const [clock]=await tx<{day:string}>`select (now() at time zone 'Asia/Makassar')::date::text as day`;
        const issue=backlogCreateIssue(data,clock.day);
        if(issue)return fail(issue);
        const [unit, part] = await Promise.all([
          tx`select 1 from units where site_id=${a.site.id} and cn_unit=${cn} and status='Aktif'`,
          tx`select 1 from components where site_id=${a.site.id} and nama=${component} and status='Aktif'`,
        ]);
        if (!unit.length || !part.length) return fail("Unit atau Part tidak aktif / tidak terdaftar.");
        const duplicates = await tx<{id:number}>`select id from part_backlogs
          where site_id=${a.site.id} and cn_unit=${cn} and component_name=${component}
          and kind=${data.kind} and work_status in ('open','scheduled')
          order by id desc limit 1 for update`;
        if (duplicates.length) return fail(`Backlog aktif untuk unit dan part ini sudah ada (#${duplicates[0].id}). Buka dan perbarui backlog tersebut.`);
        const rows = await tx<{id:number}>`insert into part_backlogs
          (site_id,cn_unit,component_name,kind,problem,note,qty_needed,unit_name,priority,
           target_date,required_date,pic,created_by,updated_by)
          values (${a.site.id},${cn},${component},${data.kind},${cleaned(data.problem)},${cleaned(data.note)},
          ${data.qtyNeeded},${cleaned(data.unitName)},${data.priority},${data.targetDate},${data.requiredDate},
          ${cleaned(data.pic)},${context.userId},${context.userId}) returning id`;
        const itemId = Number(rows[0].id);
        await tx`insert into backlog_updates (site_id,backlog_id,action,detail,actor_id)
          values (${a.site.id},${itemId},'dibuat','Backlog kebutuhan part dibuat',${context.userId})`;
        const { audit } = await import("@/lib/access.server");
        await audit(tx,{viewer:a.viewer,siteId:a.site.id,aksi:"buat",entitas:"backlog",entitasId:itemId,
          ringkasan:`Buat backlog ${cn} / ${component}`,after:{...data,cn,component}});
        return { ok: true as const, id: itemId };
      });
      return result;
    } catch { return fail("Gagal membuat backlog. Periksa data dan coba lagi."); }
  });
export const updateBacklog = createServerFn({ method: "POST" })
  .middleware([signedIn]).validator(editSchema)
  .handler(async ({ data, context }) => {
    const a = await authorize(context.userId, data.site, "write");
    if (![data.targetDate, data.etaDate].every(validDate)) return fail("Tanggal tidak valid.");
    try {
      return await withTransaction(async (tx) => {
        await lockEvents(tx,a.site.id);
        const rows = await tx<RecordRow>`select * from part_backlogs where site_id=${a.site.id} and id=${data.id} for update`;
        if (!rows.length) return fail("Backlog tidak ditemukan.");
        const old = rows[0];
        if (old.work_status === "done" || old.work_status === "cancelled") return fail("Backlog yang sudah selesai atau dibatalkan tidak dapat diubah.");
        const completionReason=cleaned(data.completionReason??"");
        const progressIssue=backlogProgressIssue({...data,qtyNeeded:Number(old.qty_needed),qtyReceived:Number(old.qty_received),
          creationDay:backlogWitaDay(old.created_at),previousTarget:old.target_date,completionReason});
        if(progressIssue)return fail(progressIssue);
        const qtyReceived = Number(old.qty_received) + data.receivedDelta;
        if (qtyReceived > Number(old.qty_needed)) return fail("Jumlah diterima melebihi kebutuhan.");
        // Receiving quantities are the source of truth, never a manually selected status.
        // A partial receipt cannot exist at zero received, and a fully received item
        // cannot be marked "in shipping" again by another client.
        let procurementStatus = data.procurementStatus;
        if (qtyReceived === Number(old.qty_needed)) procurementStatus = "available";
        else if (qtyReceived > 0) procurementStatus = "partial";
        else if (procurementStatus === "available" || procurementStatus === "partial")
          return fail("Belum ada part diterima. Catat jumlah penerimaan terlebih dahulu; status Diterima sebagian / Part tersedia akan terisi otomatis.");
        const eventId = data.workStatus === "done" ? data.eventId : null;
        let historicalException: Extract<Awaited<ReturnType<typeof reviewBacklogEvidence>>,{ok:true}>["historicalException"];
        if (data.workStatus === "done") {
          if (eventId == null) return fail("Pilih catatan penggantian aktual untuk menutup backlog.");
          const review=await reviewBacklogEvidence(tx,a.site.id,data.id,old.cn_unit,old.component_name,eventId,{confirmed:data.historicalConfirmed,reason:data.historicalReason});
          if(!review.ok) return fail(review.message);
          historicalException=review.historicalException;
        }
        await tx`update part_backlogs set procurement_status=${procurementStatus},
          work_status=${data.workStatus},priority=${data.priority},target_date=${data.targetDate},
          eta_date=${data.etaDate},request_number=${cleaned(data.requestNumber)},
          po_number=${cleaned(data.poNumber)},pic=${cleaned(data.pic)},note=${cleaned(data.note)},
          qty_received=${qtyReceived},completed_event_id=${eventId},updated_by=${context.userId},
          updated_at=now() where site_id=${a.site.id} and id=${data.id}`;
        if (data.receivedDelta > 0) await tx`insert into backlog_receipts (site_id,backlog_id,qty,note,actor_id)
          values (${a.site.id},${data.id},${data.receivedDelta},${cleaned(data.receiptNote)},${context.userId})`;
        const after = { procurementStatus,workStatus:data.workStatus,priority:data.priority,
          targetDate:data.targetDate,etaDate:data.etaDate,requestNumber:cleaned(data.requestNumber),
          poNumber:cleaned(data.poNumber),pic:cleaned(data.pic),note:cleaned(data.note),
          qtyReceived,eventId, ...(data.workStatus==="done"&&completionReason?{completionReason}: {}), ...(historicalException?{historicalException}:{}) };
        const details=[data.receivedDelta>0?`Diterima +${data.receivedDelta} ${old.unit_name}. ${cleaned(data.receiptNote)}`:"Status / informasi backlog diperbarui"];
        if(data.workStatus==="done"&&completionReason)details.push(`Alasan penyelesaian: ${completionReason}`);
        if(historicalException)details.push(historicalExceptionDetail(historicalException));
        await tx`insert into backlog_updates (site_id,backlog_id,action,detail,before_data,after_data,actor_id)
          values (${a.site.id},${data.id},${data.workStatus==='done'?'selesai':data.workStatus==='cancelled'?'dibatalkan':'diperbarui'},
          ${details.join(" · ")},
          ${JSON.stringify(old)}::jsonb,${JSON.stringify(after)}::jsonb,${context.userId})`;
        const { audit } = await import("@/lib/access.server");
        await audit(tx,{viewer:a.viewer,siteId:a.site.id,aksi:"ubah",entitas:"backlog",entitasId:data.id,
          ringkasan:`Perbarui backlog ${old.cn_unit} / ${old.component_name}`,before:old,after});
        return { ok: true as const };
      });
    } catch { return fail("Gagal memperbarui backlog. Silakan ulangi."); }
  });

/** Explicit hard delete by an authorized site admin; replacement events are never deleted. */
export const deleteBacklog = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.object({ site: siteKode, id, confirmation: z.string().max(40) }))
  .handler(async ({ data, context }) => {
    const a = await authorize(context.userId, data.site, "write");
    if (!backlogDeleteConfirmed(data.confirmation)) return fail("Konfirmasi tidak cocok. Ketik HAPUS.");
    try {
      return await withTransaction(async (tx) => {
        const rows = await tx<RecordRow>`select * from part_backlogs where site_id=${a.site.id} and id=${data.id} for update`;
        if (!rows.length) return fail("Backlog tidak ditemukan di site ini.");
        const previous = rows[0];
        // Closed maintenance records must remain in history. Use cancellation for records that will not be executed.
        if (previous.work_status === "done" || previous.work_status === "cancelled") return fail("Backlog selesai atau dibatalkan tersimpan sebagai histori dan tidak dapat dihapus.");
        const receipts = await tx<{qty:number;note:string;received_at:string}>`select qty,note,received_at from backlog_receipts where site_id=${a.site.id} and backlog_id=${data.id} order by id`;
        const history = await tx<{action:string;detail:string;created_at:string}>`select action,detail,created_at from backlog_updates where site_id=${a.site.id} and backlog_id=${data.id} order by id`;
        const { audit } = await import("@/lib/access.server");
        await audit(tx, { viewer: a.viewer, siteId: a.site.id, aksi: "hapus", entitas: "backlog",
          entitasId: data.id, ringkasan: `Hapus backlog #${data.id}: ${previous.cn_unit} / ${previous.component_name}`,
          before: { ...previous, receipts, history } });
        // ON DELETE CASCADE removes the backlog-only receipt and update rows.
        // Associated events/GANTI KOMPONEN history remain untouched.
        const deleted = await tx<{id:number}>`delete from part_backlogs where site_id=${a.site.id} and id=${data.id} returning id`;
        if (deleted.length !== 1) throw new Error("Delete target changed");
        return { ok: true as const };
      });
    } catch { return fail("Gagal menghapus backlog. Coba lagi."); }
  });

export const reopenBacklog = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.object({site:siteKode,id,reason:z.string().trim().min(3).max(500)}))
  .handler(async ({data,context})=>{
    const a=await authorize(context.userId,data.site,"write");
    try {
      return await withTransaction(async tx=>{
        await lockEvents(tx,a.site.id);
        const rows=await tx<RecordRow>`select * from part_backlogs where site_id=${a.site.id} and id=${data.id} for update`;
        const old=rows[0];
        if(!old || old.work_status!=="done") return fail("Hanya backlog selesai yang dapat dibuka kembali.");
        const duplicate=await tx<{id:number}>`select id from part_backlogs where site_id=${a.site.id} and cn_unit=${old.cn_unit} and component_name=${old.component_name} and kind=${old.kind} and work_status in ('open','scheduled')`;
        if(duplicate.length) return fail(`Backlog aktif #${duplicate[0].id} sudah ada untuk unit dan part ini. Selesaikan konflik terlebih dahulu.`);
        await tx`update part_backlogs set work_status='open',completed_event_id=null,updated_by=${context.userId},updated_at=now() where site_id=${a.site.id} and id=${data.id}`;
        const after={...old,work_status:"open",completed_event_id:null,reason:data.reason};
        await tx`insert into backlog_updates (site_id,backlog_id,action,detail,before_data,after_data,actor_id) values (${a.site.id},${data.id},'dibuka kembali',${"Pembatalan penyelesaian (bukti #"+old.completed_event_id+"): "+data.reason},${JSON.stringify(old)}::jsonb,${JSON.stringify(after)}::jsonb,${context.userId})`;
        const {audit}=await import("@/lib/access.server");
        await audit(tx,{viewer:a.viewer,siteId:a.site.id,aksi:"ubah",entitas:"backlog",entitasId:data.id,ringkasan:"Batalkan penyelesaian backlog #"+data.id,before:old,after});
        return {ok:true as const};
      });
    } catch(err) {
      if(typeof err==="object" && err && "code" in err && err.code==="23505") return fail("Sudah ada backlog aktif untuk unit dan part ini.");
      return fail("Gagal membatalkan penyelesaian. Silakan ulangi.");
    }
  });

/** Read just the currently available candidates. User chooses one explicitly after Catat. */
export const getReplacementBacklogCandidates=createServerFn({method:"POST"})
  .middleware([signedIn]).validator(z.object({site:siteKode,eventIds:z.array(id).min(1).max(20)}))
  .handler(async ({data,context})=>{
    const a=await authorize(context.userId,data.site,"write");
    return replacementBacklogCandidates(await getSql(),a.site.id,[...new Set(data.eventIds)]);
  });

export const closeBacklogFromCatat=createServerFn({method:"POST"})
  .middleware([signedIn]).validator(z.object({site:siteKode,id,eventId:id,completionReason:z.string().max(500).optional(),historicalConfirmed:z.boolean().optional(),historicalReason:z.string().max(500).optional()}))
  .handler(async ({data,context})=>{
    const a=await authorize(context.userId,data.site,"write");
    try {
      return await withTransaction(async tx=>{
        const result=await completeBacklogFromEvent(tx,a.site.id,data.id,data.eventId,context.userId,data.completionReason??"",{confirmed:data.historicalConfirmed,reason:data.historicalReason});
        if(!result.ok)return fail(result.message);
        if(!result.alreadyCompleted){
          const {audit}=await import("@/lib/access.server");
          await audit(tx,{viewer:a.viewer,siteId:a.site.id,aksi:"ubah",entitas:"backlog",entitasId:data.id,
            ringkasan:`Tutup backlog #${data.id} dari catatan ganti #${data.eventId}`,before:result.before,after:result.after});
        }
        return {ok:true as const};
      });
    }catch{return fail("Gagal menutup backlog. Catatan ganti tetap tersimpan. Coba lagi.");}
  });
