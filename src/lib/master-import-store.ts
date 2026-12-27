import type { Sql } from "./db.ts";
import { readWorkTaxonomy,workCategoriesAvailable } from "./work-category-store.ts";
import type { MasterExisting, MasterPlan } from "./master-import-plan.ts";

const asStatus = (v: string) => v === "Nonaktif" ? "Nonaktif" as const : "Aktif" as const;

/** Same exact site-scoped rows for both preview and save. Lock master rows
 * during save so a reviewed update cannot silently overwrite a newer edit. */
export async function readExistingMasters(sql: Sql, siteId: number, lock = false): Promise<MasterExisting> {
  const suffix = lock ? " for update" : "";
  const [units, components, taxonomy, categories] = await Promise.all([
    sql.query<{ cn_unit: string; eq_model: string; eq_type: string; kategori: string; section: string; status: string; avg_override: number | null }>(
      "select cn_unit,eq_model,eq_type,kategori,section,status,avg_override from units where site_id=$1 order by cn_unit"+suffix,[siteId]),
    sql.query<{ nama: string; spo_hm: number; brand: string; status: string }>(
      "select nama,spo_hm,brand,status from components where site_id=$1 order by nama"+suffix,[siteId]),
    readWorkTaxonomy(sql,siteId,lock),
    sql.query<{ nama: string; avg_hm_hari: number; sort_order: number }>(
      "select nama,avg_hm_hari,sort_order from categories where site_id=$1 order by sort_order,nama"+suffix,[siteId]),
  ]);
  return {
    units: units.map(v => ({ cn:v.cn_unit,model:v.eq_model,eqType:v.eq_type,kategori:v.kategori,section:v.section,status:asStatus(v.status),avgOverride:v.avg_override==null?null:Number(v.avg_override) })),
    components: components.map(v => ({ nama:v.nama,spoHm:Number(v.spo_hm),brand:v.brand,status:asStatus(v.status) })),
    problems: taxonomy.problems.map(v => ({nama:v.nama,...(taxonomy.available?{workCategoryCode:v.workCategory?.code??null,workCategoryName:v.workCategory?.label??"",workCategoryBehavior:v.workCategory?.behavior??null}:{})})),
    workCategoryAvailable:taxonomy.available,workCategories:taxonomy.categories,
    categories: categories.map(v => ({nama:v.nama,avgHmHari:Number(v.avg_hm_hari),sort:Number(v.sort_order)})),
  };
}


/** Execute only a validated plan in the caller's transaction. Batch writes
 * preserve master identities and all foreign-key history. */
export async function applyMasterPlan(tx:Sql,siteId:number,viewer:{id:string|null;email:string},plan:MasterPlan){
  if(plan.errors.length)throw new Error("Invalid master plan");
  // Batch inserts and updates by site and exact stored identity. All SQL
  // values are parameterized, identifiers below are fixed in code.
  const insertRows = async (table: string,columns: string[],values: unknown[][]) => {
    for (let offset=0;offset<values.length;offset+=80) {
      const batch=values.slice(offset,offset+80),params:unknown[]=[];
      const tuples=batch.map((row,i)=>{params.push(...row);return "(" + columns.map((_,j)=>"$"+(i*columns.length+j+1)).join(",") + ")";});
      await tx.query(`insert into ${table} (${columns.join(", ")}) values ${tuples.join(",")}`,params);
    }
  };
  const inserted = <T,>(items: {before:T|null;after:T}[]) => items.filter(v=>!v.before).map(v=>v.after);
  const changed = <T,>(items: {before:T|null;after:T}[]) => items.filter(v=>v.before).map(v=>v.after);
  // Categories first (new category can drive a new unit's auto-category).
  await insertRows("categories",["site_id","nama","avg_hm_hari","sort_order"],inserted(plan.categories).map(v=>[siteId,v.nama,v.avgHmHari,v.sort]));
  const cats=changed(plan.categories);
  if(cats.length) await tx`update categories c set avg_hm_hari=x."avgHmHari"
    from jsonb_to_recordset(${JSON.stringify(cats)}::jsonb) as x(nama text,"avgHmHari" double precision)
    where c.site_id=${siteId} and c.nama=x.nama`;
  await insertRows("units",["site_id","cn_unit","eq_model","eq_type","kategori","section","status","avg_override"],
    inserted(plan.units).map(v=>[siteId,v.cn,v.model,v.eqType,v.kategori,v.section,v.status,v.avgOverride]));
  const units=changed(plan.units);
  if(units.length) await tx`update units u set eq_model=x.model,eq_type=x."eqType",kategori=x.kategori,section=x.section,status=x.status,avg_override=x."avgOverride",updated_at=now()
    from jsonb_to_recordset(${JSON.stringify(units)}::jsonb) as x(cn text,model text,"eqType" text,kategori text,section text,status text,"avgOverride" double precision)
    where u.site_id=${siteId} and u.cn_unit=x.cn`;
  await insertRows("components",["site_id","nama","spo_hm","brand","status"],inserted(plan.components).map(v=>[siteId,v.nama,v.spoHm,v.brand,v.status]));
  const comps=changed(plan.components);
  if(comps.length) await tx`update components c set spo_hm=x."spoHm",brand=x.brand,status=x.status
    from jsonb_to_recordset(${JSON.stringify(comps)}::jsonb) as x(nama text,"spoHm" integer,brand text,status text)
    where c.site_id=${siteId} and c.nama=x.nama`;
  if(plan.problems.length){
    if(await workCategoriesAvailable(tx)){
      await insertRows("problems",["site_id","nama","work_category_code"],inserted(plan.problems).map(v=>[siteId,v.nama,v.workCategoryCode??null]));
      const jobs=changed(plan.problems);
      if(jobs.length)await tx`update problems p set work_category_code=x."workCategoryCode"
        from jsonb_to_recordset(${JSON.stringify(jobs)}::jsonb) as x(nama text,"workCategoryCode" text)
        where p.site_id=${siteId} and p.nama=x.nama`;
    }else{
      if(changed(plan.problems).length||inserted(plan.problems).some(v=>v.workCategoryCode))throw new Error("Kategori pekerjaan belum tersedia");
      await insertRows("problems",["site_id","nama"],inserted(plan.problems).map(v=>[siteId,v.nama]));
    }
  }
  const auditRows = [
    ...plan.units.map(v=>({entity:"unit",id:v.after.cn,...v})),
    ...plan.components.map(v=>({entity:"komponen",id:v.after.nama,...v})),
    ...plan.problems.map(v=>({entity:"kerusakan",id:v.after.nama,...v})),
    ...plan.categories.map(v=>({entity:"kategori",id:v.after.nama,...v})),
  ];
  for(let offset=0;offset<auditRows.length;offset+=80){
    const params:unknown[]=[];
    const tuples=auditRows.slice(offset,offset+80).map((v,i)=>{
      const action=v.before?"ubah":"tambah";
      params.push(viewer.id,viewer.email,siteId,action,v.entity,v.id,
        `Impor master: ${action} ${v.entity} ${v.id}`,v.before?JSON.stringify(v.before):null,JSON.stringify(v.after));
      const start=i*9;
      return "("+Array.from({length:7},(_,j)=>"$"+(start+j+1)).join(",")+",$"+(start+8)+"::jsonb,$"+(start+9)+"::jsonb)";
    });
    await tx.query(`insert into audit_log (user_id,user_email,site_id,aksi,entitas,entitas_id,ringkasan,before,after) values ${tuples.join(",")}`,params);
  }
}
