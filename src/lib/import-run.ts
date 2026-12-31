/**
 * Database reads and the all-or-nothing import, shared by the server functions
 * (src/lib/api.ts) and the tests. No TanStack imports so node can test it.
 */
import { createHash } from "node:crypto";
import type { Sql } from "@/lib/db";
import type { CategoryRec, ComponentRec, EventRec, UnitRec } from "@/lib/engine";
import { dbMessage, planImport, type MechanicUpdate, type HmWorkUpdate, type ImportPsEvidence, type ImportPlan } from "@/lib/import-plan";
import type { ImportRow } from "@/lib/schemas";
import { readWorkTaxonomy, attachWorkCategories } from "@/lib/work-category-store";
import { normalizeMechanicName, splitMechanicNames, verifiedMechanicRawKeys, type MechanicRef } from "@/lib/mechanic-identity";

export type WithTx = <T>(fn: (tx: Sql) => Promise<T>) => Promise<T>;

type UnitRow = {
  cn_unit: string;
  eq_model: string;
  eq_type: string;
  kategori: string;
  site: string;
  section: string;
  status: string;
  avg_override: number | null;
};

type ComponentRow = {
  id: number;
  nama: string;
  spo_hm: number;
  brand: string;
  status: string;
};


type CategoryRow = {
  id: number;
  nama: string;
  avg_hm_hari: number;
  sort_order: number;
};

export type EventRow = {
  id: number;
  jenis: "GANTI KOMPONEN" | "UPDATE HM";
  cn_unit: string;
  tanggal: string;
  hm: number;
  komponen: string | null;
  problem: string | null;
  mechanic_name?: string | null;
  mechanic_name_display?: string | null;
  mechanic_refs?: MechanicRef[] | null;
  note?: string | null;
};

export function mapUnit(r: UnitRow): UnitRec {
  return {
    cn: r.cn_unit,
    model: r.eq_model,
    eqType: r.eq_type,
    kategori: r.kategori,
    site: r.site,
    section: r.section,
    status: r.status,
    avgOverride: r.avg_override == null ? null : Number(r.avg_override),
  };
}

export function mapComponent(r: ComponentRow): ComponentRec {
  return {
    id: Number(r.id),
    nama: r.nama,
    spoHm: Number(r.spo_hm),
    brand: r.brand,
    status: r.status,
  };
}

export function mapEvent(r: EventRow): EventRec {
  const mechanics=(r.mechanic_refs??[]).map(e=>({...e,id:Number(e.id)}));
  const rawNames=splitMechanicNames(r.mechanic_name);
  const matchedNames=verifiedMechanicRawKeys(mechanics);
  const unresolved=rawNames.filter(name=>!matchedNames.has(normalizeMechanicName(name)));
  const partial=unresolved.length>0&&unresolved.length<rawNames.length;
  const counts=new Map<string,number>();
  for(const e of mechanics){const key=normalizeMechanicName(e.name);counts.set(key,(counts.get(key)??0)+1);}
  const knownDisplay=mechanics.length?mechanics.map(e=>(counts.get(normalizeMechanicName(e.name))??0)>1?e.name+" · "+e.nrp:e.name).join(", "):r.mechanic_name_display??r.mechanic_name??null;
  const display=partial?[knownDisplay,...unresolved].filter(Boolean).join(", "):knownDisplay;
  return {
    id: Number(r.id),
    jenis: r.jenis,
    cn: r.cn_unit,
    tanggal: String(r.tanggal).slice(0, 10),
    hm: r.hm == null ? null : Number(r.hm),
    komponen: r.komponen,
    problem: r.problem,
    mechanicName: r.mechanic_name ?? null,
    mechanicNameDisplay: display,
    ...(r.mechanic_refs!==undefined?{mechanics}:{}),
    ...(r.note ? {note:r.note} : {}),
  };
}

/** Masters + events of ONE site. `site` on each unit is the site's name. */
export async function readMasters(sql: Sql, siteId: number) {
  const [units, components, taxonomy, categories, events] = await Promise.all([
    sql<UnitRow>`select u.cn_unit, u.eq_model, u.eq_type, u.kategori, s.nama as site, u.section, u.status, u.avg_override
      from units u join sites s on s.id = u.site_id where u.site_id = ${siteId} order by u.cn_unit`,
    sql<ComponentRow>`select id, nama, spo_hm, brand, status from components where site_id = ${siteId} order by nama`,
    readWorkTaxonomy(sql,siteId),
    sql<CategoryRow>`select id, nama, avg_hm_hari, sort_order from categories where site_id = ${siteId} order by sort_order, nama`,
    sql<EventRow>`select ev.id, ev.jenis, ev.cn_unit, ev.tanggal, ev.hm, ev.komponen, ev.problem, ev.mechanic_name, to_jsonb(ev)->>'note' as note,
      coalesce(m.names, ev.mechanic_name) as mechanic_name_display, m.refs as mechanic_refs
      from events ev
      left join (select em.event_id, em.site_id, string_agg(emp.full_name, ', ' order by emp.full_name,emp.id) as names,
          json_agg(json_build_object('id',emp.id,'name',emp.full_name,'nrp',emp.nrp,'rawName',em.raw_name_snapshot,'rawNames',coalesce((select json_agg(r.raw_name) from event_mechanic_reviews r where r.site_id=em.site_id and r.event_id=em.event_id and r.verified_employee_id=emp.id and r.status='verified'),'[]'::json)) order by emp.full_name,emp.id) as refs
        from event_mechanics em join employees emp on emp.id=em.employee_id
        join employee_sites es on es.employee_id=em.employee_id and es.site_id=em.site_id where em.site_id=${siteId}
        group by em.event_id,em.site_id) m on m.event_id=ev.id and m.site_id=ev.site_id
      where ev.site_id = ${siteId} order by ev.id`,
  ]);
  return {
    units: units.map(mapUnit),
    components: components.map(mapComponent),
    problems:taxonomy.problems,
    workCategories:taxonomy.categories,
    workCategoryAvailable:taxonomy.available,
    categories: categories.map(
      (c) =>
        ({
          id: Number(c.id),
          nama: c.nama,
          avgHmHari: Number(c.avg_hm_hari),
          sort: Number(c.sort_order),
        }) satisfies CategoryRec,
    ),
    events: attachWorkCategories(events.map(mapEvent),taxonomy),
  };
}

/** Text alone is never linked to an employee; queue precise raw-name
 * occurrences for human review. Existing verified links remain authoritative. */
export async function queueLegacyMechanics(tx:Sql,siteId:number,eventIds?:readonly number[]){
  if(eventIds?.length===0)return;
  const ids=eventIds?[...eventIds]:null;
  await tx`insert into event_mechanic_reviews(event_id,site_id,raw_name,status)
    select distinct e.id,e.site_id,trim(n.raw_name),'pending'
    from events e cross join lateral regexp_split_to_table(coalesce(e.mechanic_name,''),',') as n(raw_name)
    where e.site_id=${siteId} and (${ids}::int[] is null or e.id=any(${ids}::int[]))
      and (e.jenis='GANTI KOMPONEN' or e.problem is not null) and trim(n.raw_name)<>''
      and not exists(select 1 from event_mechanics em join employee_sites es on es.employee_id=em.employee_id and es.site_id=em.site_id
        cross join lateral regexp_split_to_table(em.raw_name_snapshot,',') as snapshot(raw_name)
        where em.site_id=e.site_id and em.event_id=e.id and lower(trim(snapshot.raw_name))=lower(trim(n.raw_name)))
    on conflict(event_id,raw_name) do nothing`;
}

/** Preview and commit use the same site-scoped actual PS evidence. */
export async function readImportMasters(sql:Sql,siteId:number){
  const masters=await readMasters(sql,siteId);
  const exists=await sql<{name:string|null}>`select to_regclass('public.ps_service_plans')::text as name`;
  const psEvidence:ImportPsEvidence[]=exists[0]?.name ? (await sql<{source_event_id:number|null;cn_unit:string;actual_date:string;actual_hm:number;target_hm:number}>`
    select source_event_id,cn_unit,actual_date,actual_hm,coalesce((to_jsonb(p)->>'actual_target_hm')::int,milestone_hm) as target_hm
    from ps_service_plans p where site_id=${siteId} and actual_date is not null and actual_hm is not null
  `).map(p=>({sourceEventId:p.source_event_id==null?null:Number(p.source_event_id),cn:p.cn_unit,tanggal:String(p.actual_date).slice(0,10),hm:Number(p.actual_hm),targetHm:Number(p.target_hm)})) : [];
  return {...masters,psEvidence};
}

/** Serialize writers to ONE site's events so two saves can't both pass the HM checks. Other sites are not blocked. */
export async function lockEvents(tx: Sql, siteId: number): Promise<void> {
  await tx`select pg_advisory_xact_lock(4207311, ${siteId}::int)`;
}

export type ImportResult = {
  ok: boolean;
  message: string;
  added: number;
  updated: number;
  updatedHmWork?: number;
  updatedMechanics?: number;
  skipped: number;
  rejected: number;
  /** Deliberately omitted rows in a successful, explicitly selected import. */
  excluded?: number;
  /** Every rejected row ("Baris 12 (CN): alasan."), capped at 200 for the summary banner. */
  errors?: string[];
};

/** Digest only the reviewed actions; a concurrent change must be reviewed again. */
export function importPlanSignature(siteId:number,plan:ImportPlan):string{
  return createHash("sha256").update(JSON.stringify([siteId,plan.pending,plan.updates,plan.hmWorkUpdates,plan.validIndices,plan.invalidRows,plan.skipped])).digest("hex");
}

/**
 * Import rows in ONE transaction. Any rejected row, or any database error part
 * way through, leaves the events table exactly as it was.
 */
export async function runImportWith(
  withTx: WithTx, siteId: number, rows: ImportRow[], today: string,
  after?: (tx: Sql, added: number, updated: number, changes: MechanicUpdate[], hmWorkChanges: HmWorkUpdate[]) => Promise<void>,
  updateMechanics = false,
  selectedRows?: readonly number[],
  ackMissingHm=false,
  fillHmWork=false,
  reviewedSignature?:string,
): Promise<ImportResult> {
  try {
    return await withTx(async (tx) => {
      await lockEvents(tx, siteId);
      const masters = await readImportMasters(tx, siteId);
      let plan = planImport(rows, masters, today, updateMechanics, fillHmWork);
      if(reviewedSignature!==undefined&&reviewedSignature!==importPlanSignature(siteId,plan)){
        return {ok:false,message:"Data berubah sejak pratinjau. Pilih ulang file dan tinjau perubahan sebelum impor.",added:0,updated:0,skipped:0,rejected:rows.length};
      }
      // Revalidate the original workbook first, even on a partial import. This
      // prevents accepting conflicting first rows while silently dropping the rest.
      if (selectedRows !== undefined && !plan.blocked) {
        const valid = new Set(plan.validIndices);
        const chosen = new Set(selectedRows);
        if (!selectedRows.length || chosen.size !== selectedRows.length || selectedRows.some(index => !valid.has(index))) {
          return {ok:false,message:"Pilihan baris berubah atau tidak valid. Tinjau ulang file sebelum impor.",added:0,updated:0,skipped:0,rejected:rows.length};
        }
        plan = planImport(rows.filter((_,index)=>chosen.has(index)), masters, today, updateMechanics, fillHmWork);
      }
      if (plan.errors.length) {
        const preview = plan.errors.slice(0, 5).join(" ");
        const more = plan.errors.length > 5 ? ` +${plan.errors.length - 5} masalah lain.` : "";
        return {
          ok: false,
          message: `Tidak ada yang diimpor: ${plan.errors.length} baris ditolak. Perbaiki lalu impor lagi. ${preview}${more}`,
          added: 0,
          updated: 0,
          skipped: plan.skipped,
          rejected: plan.errors.length,
          errors: plan.errors.slice(0, 200),
        };
      }
      const missingHmNew=plan.pending.filter(row=>row.jenis==="GANTI KOMPONEN"&&row.hm==null).length;
      if(missingHmNew>0&&!ackMissingHm){
        return {ok:false,message:`Konfirmasi ${missingHmNew} catatan ganti part tanpa HM sebelum impor. Umur dan jadwal belum bisa dihitung.`,added:0,updated:0,skipped:plan.skipped,rejected:missingHmNew};
      }
      for (let offset = 0; offset < plan.pending.length; offset += 80) {
        const chunk = plan.pending.slice(offset, offset + 80);
        const values: unknown[] = [];
        const hasNote=chunk.some(r=>r.note);
        const width=hasNote?9:8;
        const tuples = chunk.map((row, index) => {
          const base = index * width;
          values.push(siteId, row.jenis, row.cn, row.tanggal, row.hm, row.komponen, row.problem, row.mechanicName ?? null,...(hasNote?[row.note??""]:[]));
          return "(" + Array.from({ length: width }, (_, column) => "$" + (base + column + 1)).join(",") + ")";
        });
        const inserted=await tx.query<{id:number}>(`insert into events (site_id, jenis, cn_unit, tanggal, hm, komponen, problem, mechanic_name${hasNote?", note":""}) values ${tuples.join(",")} returning id`, values);
        await queueLegacyMechanics(tx,siteId,inserted.map(e=>Number(e.id)));
      }
      for (const change of plan.updates) {
        // All validations happened before writes; lockEvents serializes writers per site.
        // Restrict the update to the original event id, site, type and identity.
        const modified = await tx<{ id: number }>`update events set mechanic_name = ${change.after}
          where site_id = ${siteId} and id = ${change.id}
          and jenis = 'GANTI KOMPONEN' and cn_unit = ${change.cn}
          and tanggal = ${change.tanggal} and hm is not distinct from ${change.hm}
          and komponen = ${change.komponen}
          returning id`;
        if (modified.length !== 1) throw new Error("Import target changed during processing");
        // A name-only import is never identity verification. Existing verified
        // relations are blocked in preview and under the same site lock.
        const links=await tx`select 1 from event_mechanics where site_id=${siteId} and event_id=${change.id}`;
        if(links.length)throw new Error("Mekanik sudah terverifikasi. Ubah melalui detail catatan agar identitas tidak tertukar.");
        await queueLegacyMechanics(tx,siteId,[change.id]);
      }
      // Batch exact updates; only an empty job may be filled. No date, HM,
      // mechanic, notes, links, or PS verification state are edited.
      for (let offset=0;offset<plan.hmWorkUpdates.length;offset+=80){
        const chunk=plan.hmWorkUpdates.slice(offset,offset+80);
        const params:unknown[]=[siteId];
        const values=chunk.map(c=>{
          const n=params.length;
          params.push(c.id,c.cn,c.tanggal,c.hm,c.after);
          return `($${n+1}::int,$${n+2}::text,$${n+3}::date,$${n+4}::int,$${n+5}::text)`;
        });
        const changed=await tx.query<{id:number}>(`update events e set problem=v.problem
          from (values ${values.join(",")}) as v(id,cn,tanggal,hm,problem)
          where e.site_id=$1 and e.id=v.id and e.jenis='UPDATE HM' and e.cn_unit=v.cn
          and e.tanggal=v.tanggal and e.hm=v.hm and coalesce(btrim(e.problem),'')=''
          returning e.id`,params);
        if(changed.length!==chunk.length)throw new Error("Import target changed during processing");
      }
      const updated=plan.updates.length+plan.hmWorkUpdates.length;
      if (after) await after(tx, plan.pending.length, updated, plan.updates,plan.hmWorkUpdates);
      return {
        ok: true,
        message: `${plan.pending.length} data baru, ${plan.updates.length} nama mekanik diperbarui, ${plan.hmWorkUpdates.length} jenis pekerjaan HM dilengkapi, ${plan.skipped} dilewati.`,
        added: plan.pending.length,
        updated,
        updatedHmWork:plan.hmWorkUpdates.length,
        updatedMechanics:plan.updates.length,
        skipped: plan.skipped,
        rejected: 0,
        excluded: selectedRows ? rows.length-selectedRows.length : 0,
      };
    });
  } catch (err) {
    return { ok: false, message: `Tidak ada yang diimpor. ${dbMessage(err)}`, added: 0, updated: 0, skipped: 0, rejected: rows.length };
  }
}
