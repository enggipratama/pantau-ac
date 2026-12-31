import { resolveUnitCategory } from "@/lib/category-integrity";
import { scanHmQuality, validHmReading } from "@/lib/hm-quality";
import { isRealIsoDate, type ComponentRec, type CategoryRec, type EventRec, type ProblemRec, type UnitRec } from "@/lib/engine";

export type ValidationKind = "hm" | "duplicate" | "master" | "work" | "date";
export type MasterTarget = { tab: "unit" | "komponen" | "problem" | "kategori"; q: string };
export type ValidationIssue = { kind: ValidationKind; label: string; detail?: string; relatedIds?: number[]; master?: MasterTarget };
export type ValidationRow = { key: string; cn: string; event?: EventRec; issues: ValidationIssue[] };
export type ValidationInput = { events: readonly EventRec[]; units: readonly UnitRec[]; components: readonly ComponentRec[]; categories: readonly CategoryRec[]; problems: readonly ProblemRec[]; today: string };
const fmt = (n:number) => n.toLocaleString("id-ID", {maximumFractionDigits:1});
const goodAvg = (n:number|null|undefined) => n != null && Number.isFinite(n) && n>0 && n<=24;

/** Read-only findings from a single site/Section snapshot. One row per source record
 * or master unit, irrespective of how many rules match. Dates have no clock time. */
export function validateData({events,units,components,categories,problems,today}:ValidationInput):ValidationRow[] {
  const unitMap = new Map(units.map(u=>[u.cn,u]));
  const partMap = new Map(components.map(c=>[c.nama,c]));
  const categoryMap = new Map(categories.map(c=>[c.nama,c]));
  const workSet = new Set(problems.map(p=>p.nama));
  const findings = new Map<string,ValidationRow>();
  const add = (cn:string,event:EventRec|undefined,issue:ValidationIssue) => {
    const key=event?"event:"+event.id:"unit:"+cn;
    let row=findings.get(key);
    if(!row)findings.set(key,row={key,cn,event,issues:[]});
    if(!row.issues.some(i=>i.label===issue.label))row.issues.push(issue);
  };
  const groups = new Map<string,EventRec[]>();

  for(const e of events){
    const issue=(i:ValidationIssue)=>add(e.cn,e,i);
    const validDate=isRealIsoDate(e.tanggal)&&e.tanggal<=today;
    if(!isRealIsoDate(e.tanggal))issue({kind:"date",label:"Tanggal tidak valid"});
    else if(e.tanggal>today)issue({kind:"date",label:"Tanggal belum tiba"});
    if(e.hm==null)issue({kind:"hm",label:"HM belum diisi"});
    else if(!validHmReading(e.hm))issue({kind:"hm",label:"HM tidak valid",detail:"HM harus bilangan bulat, minimal 0 HM."});
    if(!unitMap.has(e.cn))issue({kind:"master",label:"Unit tidak ada di Master",master:{tab:"unit",q:e.cn}});
    if(e.jenis==="GANTI KOMPONEN"){
      const c=partMap.get(e.komponen??"");
      if(!c)issue({kind:"master",label:e.komponen?.trim()?"Part tidak ada di Master":"Part belum diisi",master:e.komponen?{tab:"komponen",q:e.komponen}:undefined});
      else if(!Number.isFinite(c.spoHm)||c.spoHm<=0)issue({kind:"master",label:"Target HM belum valid",master:{tab:"komponen",q:c.nama}});
      if(!e.problem?.trim())issue({kind:"work",label:"Jenis pekerjaan belum diisi"});
    }
    if(e.problem?.trim()&&!workSet.has(e.problem))issue({kind:"work",label:"Jenis pekerjaan tidak ada di Master",master:{tab:"problem",q:e.problem}});
    if(!validDate)continue;
    // Same identity as import: different parts on one date are not duplicates.
    const key=JSON.stringify([e.cn,e.tanggal,e.jenis,e.jenis==="GANTI KOMPONEN"?e.komponen:null]);
    const group=groups.get(key)??[];group.push(e);groups.set(key,group);
  }
  for(const group of groups.values()){
    if(group.length<2)continue;
    for(const e of group)add(e.cn,e,{kind:"duplicate",label:e.jenis==="UPDATE HM"?"Catatan HM ganda":"Catatan part ganda",detail:fmt(group.length)+" catatan dengan unit, tanggal, dan jenis/part yang sama. Periksa sebelum menghapus.",relatedIds:group.filter(o=>o.id!==e.id).map(o=>o.id)});
  }
  const eventById = new Map(events.map(e=>[e.id,e]));
  for(const [cn,issues] of scanHmQuality(events,today)){
    for(const finding of issues){
      // Invalid date and invalid/empty readings are already reported above.
      if(finding.code==="invalid-date"||finding.code==="invalid-hm")continue;
      for(const id of finding.eventIds){
        const e=eventById.get(id);
        if(!e)continue;
        const relatedIds=finding.code==="conflict"?finding.eventIds.filter(other=>eventById.get(other)?.hm!==e.hm):finding.relatedIds;
        add(cn,e,{kind:"hm",label:finding.label,detail:finding.detail,relatedIds});
      }
    }
  }
  for(const u of units){
    // Inactive units do not need a current scheduling reference.
    if(u.status!=="Aktif")continue;
    const master:MasterTarget={tab:"unit",q:u.cn};
    const issue=(i:ValidationIssue)=>add(u.cn,undefined,i);
    if(!u.section?.trim())issue({kind:"master",label:"Section belum diisi",master});
    const category=categoryMap.get(u.kategori);
    if(!category){
      const match=resolveUnitCategory(u.kategori??"",categories);
      issue({kind:"master",label:u.kategori?.trim()?"Kategori tidak ada di Master":"Kategori belum diisi",detail:match.name?`Gunakan kategori Master: ${match.name}.`:undefined,master});
    }
    if(u.avgOverride!=null&&u.avgOverride!==0&&!goodAvg(u.avgOverride))issue({kind:"master",label:"HM/hari | Acuan unit tidak valid",detail:fmt(u.avgOverride)+" HM/hari",master});
    else if(!goodAvg(u.avgOverride)&&!goodAvg(category?.avgHmHari))issue({kind:"master",label:"HM/hari | Acuan belum valid",detail:category?category.avgHmHari===0?"0 HM/hari · Acuan kategori belum tersedia":fmt(category.avgHmHari)+" HM/hari":undefined,master:category?{tab:"kategori",q:category.nama}:master});
  }
  return [...findings.values()].sort((a,b)=>(b.event?.tanggal??"").localeCompare(a.event?.tanggal??"")||a.cn.localeCompare(b.cn)||(a.event?.id??0)-(b.event?.id??0));
}
export function validationChecks(rows:readonly ValidationRow[]):Map<number,string>{
  return new Map(rows.flatMap(r=>r.event?[[r.event.id,r.issues.map(i=>i.label).join(" · ")] as const]:[]));
}
