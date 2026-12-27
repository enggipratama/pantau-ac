import type { Sql } from "./db.ts";
import type { EventRec, ProblemRec } from "./engine.ts";
import { BUILTIN_WORK_CATEGORIES, resolveWorkCategory, type WorkBehavior, type WorkCategory } from "./work-category.ts";
type CustomRow={code:string;nama:string;behavior:WorkBehavior};
type JobRow={id:number;nama:string;work_category_code?:string|null};
export async function workCategoriesAvailable(sql:Sql):Promise<boolean>{
  return Boolean((await sql<{name:string|null}>`select to_regclass('public.work_categories')::text as name`)[0]?.name);
}
export async function readWorkTaxonomy(sql:Sql,siteId:number,lock=false){
  const available=await workCategoriesAvailable(sql);
  const suffix=lock?" for update":"";
  const categories:WorkCategory[]=[...BUILTIN_WORK_CATEGORIES];
  if(available){
    const custom=await sql.query<CustomRow>("select code,nama,behavior from work_categories where site_id=$1 order by lower(nama)"+suffix,[siteId]);
    categories.push(...custom.map(c=>({code:c.code,label:c.nama,behavior:c.behavior,psInterval:null,builtin:false})));
  }
  const rows=await sql.query<JobRow>("select id,nama"+(available?",work_category_code":"")+" from problems where site_id=$1 order by nama"+suffix,[siteId]);
  const problems:ProblemRec[]=rows.map(r=>({id:Number(r.id),nama:r.nama,workCategoryCode:r.work_category_code??null,workCategory:resolveWorkCategory(r.nama,r.work_category_code,categories)}));
  const byProblem=new Map(problems.map(p=>[p.nama,p.workCategory??null]));
  return {available,categories,problems,byProblem};
}
export type WorkTaxonomy=Awaited<ReturnType<typeof readWorkTaxonomy>>;
export function attachWorkCategories(events:readonly EventRec[],taxonomy:WorkTaxonomy):EventRec[]{
  // Before migration / on a lagging standby, leave the optional event metadata
  // absent so the original safe legacy classification remains available.
  if(!taxonomy.available)return [...events];
  return events.map(e=>({...e,workCategory:e.problem?taxonomy.byProblem.get(e.problem)??null:null}));
}
export async function copyWorkCategories(tx:Sql,from:number,to:number){
  if(!await workCategoriesAvailable(tx))return;
  await tx`insert into work_categories(site_id,code,nama,behavior) select ${to},code,nama,behavior from work_categories where site_id=${from}`;
  await tx`update problems dest set work_category_code=src.work_category_code from problems src where dest.site_id=${to} and src.site_id=${from} and dest.nama=src.nama`;
}
