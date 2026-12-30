import { resolveUnitCategory } from "@/lib/category-integrity";
import { isRealIsoDate, type ComponentRec, type CategoryRec, type EventRec, type ProblemRec, type UnitRec } from "@/lib/engine";

export type ValidationKind = "hm" | "duplicate" | "master" | "work" | "date";
export type MasterTarget = { tab: "unit" | "komponen" | "problem" | "kategori"; q: string };
export type ValidationIssue = { kind: ValidationKind; label: string; detail?: string; relatedIds?: number[]; master?: MasterTarget };
export type ValidationRow = { key: string; cn: string; event?: EventRec; issues: ValidationIssue[] };
export type ValidationInput = { events: readonly EventRec[]; units: readonly UnitRec[]; components: readonly ComponentRec[]; categories: readonly CategoryRec[]; problems: readonly ProblemRec[]; today: string };
const fmt = (n:number) => n.toLocaleString("id-ID", {maximumFractionDigits:1});
const validHm = (hm:number|null): hm is number => hm != null && Number.isSafeInteger(hm) && hm >= 0;
const dayGap = (a:string,b:string) => (Date.parse(b+"T00:00:00Z")-Date.parse(a+"T00:00:00Z"))/86400000;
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
  const days = new Map<string,Map<string,EventRec[]>>();
  for(const e of events){
    const issue=(i:ValidationIssue)=>add(e.cn,e,i);
    const validDate=isRealIsoDate(e.tanggal)&&e.tanggal<=today;
    if(!isRealIsoDate(e.tanggal))issue({kind:"date",label:"Tanggal tidak valid"});
    else if(e.tanggal>today)issue({kind:"date",label:"Tanggal belum tiba"});
    if(e.hm==null)issue({kind:"hm",label:"HM belum diisi"});
    else if(!validHm(e.hm))issue({kind:"hm",label:"HM tidak valid",detail:"HM harus bilangan bulat, minimal 0 HM."});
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
    if(!validHm(e.hm))continue;
    let dates=days.get(e.cn);if(!dates)days.set(e.cn,dates=new Map());
    const rows=dates.get(e.tanggal)??[];rows.push(e);dates.set(e.tanggal,rows);
  }
  for(const group of groups.values()){
    if(group.length<2)continue;
    for(const e of group)add(e.cn,e,{kind:"duplicate",label:e.jenis==="UPDATE HM"?"Catatan HM ganda":"Catatan part ganda",detail:fmt(group.length)+" catatan dengan unit, tanggal, dan jenis/part yang sama. Periksa sebelum menghapus.",relatedIds:group.filter(o=>o.id!==e.id).map(o=>o.id)});
  }
  for(const [cn,dates] of days){
    let previous:EventRec|undefined;
    let run:EventRec[]=[],anchorIdx=0;
    for(const [,rows] of [...dates.entries()].sort(([a],[b])=>a.localeCompare(b))){
      const distinct=new Set(rows.map(e=>e.hm));
      if(distinct.size>1){
        for(const e of rows)add(cn,e,{kind:"hm",label:"HM berbeda di tanggal sama",detail:[...distinct].sort((a,b)=>a!-b!).map(n=>fmt(n!)+" HM").join(" / "),relatedIds:rows.filter(o=>o.hm!==e.hm).map(o=>o.id)});
        // Do not infer a trajectory across unresolved same-day readings.
        previous=undefined;run=[];anchorIdx=0;continue;
      }
      const current=rows[0];
      if(previous){
        const span=dayGap(previous.tanggal,current.tanggal),delta=current.hm!-previous.hm!;
        const detail=fmt(previous.hm!)+" HM → "+fmt(current.hm!)+" HM · "+fmt(span)+" hari";
        if(delta<0){
          for(const e of rows)add(cn,e,{kind:"hm",label:"HM turun",detail,relatedIds:[previous.id]});
          run=[];anchorIdx=0;
        }else if(delta>24*(span+1)||(span>=7&&delta/span>24)){
          for(const e of rows)add(cn,e,{kind:"hm",label:"Kenaikan HM tidak wajar",detail:detail+" · "+fmt(delta/span)+" HM/hari",relatedIds:[previous.id]});
        }
      }
      // With daily readings, individually plausible jumps can sum to >24 HM/day.
      // Compare the nearest prior reading at least seven calendar days away.
      while(anchorIdx+1<run.length&&dayGap(run[anchorIdx+1].tanggal,current.tanggal)>=7)anchorIdx++;
      const anchor=run[anchorIdx];
      if(anchor){
        const span=dayGap(anchor.tanggal,current.tanggal),delta=current.hm!-anchor.hm!;
        if(span>=7&&delta/span>24){
          const detail=fmt(anchor.hm!)+" HM → "+fmt(current.hm!)+" HM · "+fmt(span)+" hari · "+fmt(delta/span)+" HM/hari";
          for(const e of rows)add(cn,e,{kind:"hm",label:"Kenaikan HM tidak wajar",detail,relatedIds:[anchor.id]});
        }
      }
      run.push(current);
      previous=current;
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
