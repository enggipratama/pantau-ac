import { isRealIsoDate, type EventRec, type ComponentRec } from "./engine.ts";
import { scanHmQuality, hmIssueInInterval } from "./hm-quality.ts";
import { classifyWork, type WorkClassification } from "./repeat-breakdown.ts";
import { inferBuiltinWorkCategory, type WorkCategory } from "./work-category.ts";

export type LifetimeReading = { id:number; date:string; hm:number|null; work:string; workCategory?:WorkCategory|null };
export type LifetimeEvidence = { component:string; installed:LifetimeReading; replaced:LifetimeReading; targetHm:number };
export type LifetimeInterval = {
  cn:string; component:string; installed:LifetimeReading; replaced:LifetimeReading; targetHm:number|null;
  lifetimeHm:number|null; percent:number|null; work:WorkClassification; status:"early"|"target"|"invalid"; issue:string;
};
export type ReviewOutcome = "planned"|"failure"|"other";
export type PostServiceReview = {
  id:number; cn:string; replacementId:number; evidence:LifetimeEvidence; state:"open"|"done"|"cancelled";
  outcome:ReviewOutcome|null; cause:string; action:string; verification:string;
  reason:string; revision:number; closedDate:string|null; updatedAt:string;
};
export type EvaluationStatus = "new"|"open"|"changed"|"done"|"cancelled"|"invalid"|"scheduled";
export type EvaluationRow = {cn:string;replacementId:number;interval:LifetimeInterval|undefined;review:PostServiceReview|undefined;status:EvaluationStatus};
const validHm=(hm:number|null):hm is number=>hm!=null&&Number.isSafeInteger(hm)&&hm>=0;
const reading=(e:EventRec):LifetimeReading=>({id:e.id,date:e.tanggal,hm:e.hm,work:e.problem?.trim()??"",...(e.workCategory!==undefined?{workCategory:e.workCategory}:{})});
const order=(a:EventRec,b:EventRec)=>a.tanggal.localeCompare(b.tanggal)||a.id-b.id;

/**
 * Actual lifetime ends at the *next* recorded replacement of the same component on
 * the same unit. Never skip a missing-HM or duplicate-date replacement to invent
 * an interval. A missing first installation isn't a completed lifetime.
 */
export function buildLifetimeIntervals(events:readonly EventRec[],components:readonly Pick<ComponentRec,"nama"|"spoHm">[],today:string):LifetimeInterval[]{
  const groups=new Map<string,EventRec[]>();
  const meterIssues=scanHmQuality(events,today);
  const targets=new Map(components.map(c=>[c.nama.trim(),c.spoHm]));
  const seen=new Set<number>();
  for(const e of events){
    if(seen.has(e.id))continue;seen.add(e.id);
    if(e.jenis!=="GANTI KOMPONEN"||!e.komponen?.trim()||(isRealIsoDate(e.tanggal)&&e.tanggal>today))continue;
    const key=JSON.stringify([e.cn,e.komponen.trim()]);
    let list=groups.get(key);if(!list)groups.set(key,list=[]);list.push(e);
  }
  const result:LifetimeInterval[]=[];
  for(const list of groups.values()){
    const sorted=[...list].sort(order),groupsByDate=new Map<string,EventRec[]>();
    const invalidDate=sorted.some(e=>!isRealIsoDate(e.tanggal));
    for(const e of sorted){let day=groupsByDate.get(e.tanggal);if(!day)groupsByDate.set(e.tanggal,day=[]);day.push(e);}
    const dates=[...groupsByDate.values()];
    for(let i=1;i<dates.length;i++){
      const before=dates[i-1],after=dates[i],a=before[0],b=after[0],component=b.komponen!.trim();
      const raw=targets.get(component);const targetHm=raw!=null&&Number.isFinite(raw)&&raw>0?raw:null;
      let issue="";
      if(invalidDate)issue="Tanggal ganti tidak valid";
      else if(before.length!==1||after.length!==1)issue="Catatan part ganda di tanggal sama";
      else if(!validHm(a.hm)||!validHm(b.hm))issue="HM ganti belum valid";
      else if(b.hm<a.hm)issue="HM ganti turun";
      else {
        const meterIssue=hmIssueInInterval(meterIssues.get(b.cn)??[],a.tanggal,b.tanggal);
        if(meterIssue)issue=meterIssue.code==="rate"?"Kenaikan HM tidak wajar":"HM unit tidak konsisten";
      }
      const lifetimeHm=!issue&&validHm(a.hm)&&validHm(b.hm)?b.hm-a.hm:null;
      if(!issue&&targetHm==null)issue="Target HM belum diisi";
      const percent=lifetimeHm!=null&&targetHm!=null?lifetimeHm/targetHm*100:null;
      result.push({cn:b.cn,component,installed:reading(a),replaced:reading(b),targetHm,lifetimeHm,percent,work:classifyWork(b),
        status:issue?"invalid":lifetimeHm!<targetHm!?"early":"target",issue});
    }
  }
  return result.sort((a,b)=>b.replaced.date.localeCompare(a.replaced.date)||b.replaced.id-a.replaced.id);
}
/** Chronological replacement records, with completed intervals keyed to their
 * replacement date. Compute the intervals before any period/part filters.
 * First installation keeps its original record but has no prior lifetime.
 */
export type ReplacementHistoryRow=EventRec&{sequence:number;lifetime:number|null;spo:number|null;achievement:number|null;interval:LifetimeInterval|null;issues:string[]};
export function replacementHistoryRows(events:readonly EventRec[],components:readonly Pick<ComponentRec,"nama"|"spoHm">[],today:string):ReplacementHistoryRow[]{
  const intervals=new Map(buildLifetimeIntervals(events,components,today).map(i=>[i.replaced.id,i]));
  const standards=new Map(components.map(c=>[c.nama.trim(),c.spoHm]));
  const counts=new Map<string,number>();
  const byDate=new Map<string,number>();
  const records=events.filter(e=>e.jenis==="GANTI KOMPONEN").sort(order);
  for(const e of records){const key=JSON.stringify([e.cn,e.komponen?.trim(),e.tanggal]);byDate.set(key,(byDate.get(key)??0)+1);}
  return records.map(e=>{
    const key=JSON.stringify([e.cn,e.komponen?.trim()]),sequence=(counts.get(key)??0)+1;
    counts.set(key,sequence);
    const interval=intervals.get(e.id)??null,issues:string[]=[];
    if((byDate.get(JSON.stringify([e.cn,e.komponen?.trim(),e.tanggal]))??0)>1)issues.push("Potensi duplikasi");
    if(!(e.mechanicNameDisplay??e.mechanicName)?.trim())issues.push("Mekanik kosong");
    if(!validHm(e.hm)||interval&&interval.lifetimeHm===null)issues.push("HM tidak wajar");
    if(!e.komponen||!standards.has(e.komponen.trim()))issues.push("Part tidak ada di master");
    if(!isRealIsoDate(e.tanggal)||e.tanggal>today)issues.push("Tanggal tidak valid");
    if(interval?.issue&&!issues.includes(interval.issue))issues.push(interval.issue);
    const raw=standards.get(e.komponen?.trim()??"");
    const spo=raw!=null&&Number.isFinite(raw)&&raw>0?raw:null;
    return {...e,sequence,lifetime:interval?.lifetimeHm??null,spo,achievement:interval?.percent??null,interval,issues};
  }).reverse();
}
/** A scheduled replacement may be below target without being a premature failure. */
export function isScheduledEarly(interval:LifetimeInterval|undefined):boolean{
  return interval?.status==="early"&&interval.work==="scheduled";
}
export function lifetimeEvidence(interval:LifetimeInterval|undefined):LifetimeEvidence|null{
  return interval?.status==="early"&&interval.targetHm!=null?{component:interval.component,installed:interval.installed,replaced:interval.replaced,targetHm:interval.targetHm}:null;
}
export function lifetimeSignature(e:LifetimeEvidence|null):string{
  if(!e)return "";
  const r=(v:LifetimeReading)=>[v.id,v.date,v.hm,v.work,(v.workCategory===undefined?inferBuiltinWorkCategory(v.work):v.workCategory)?.code??null,classifyWork({jenis:"GANTI KOMPONEN",problem:v.work,workCategory:v.workCategory})];
  return JSON.stringify([e.component,r(e.installed),r(e.replaced),e.targetHm]);
}
export function evaluationRows(intervals:readonly LifetimeInterval[],reviews:readonly PostServiceReview[]):EvaluationRow[]{
  const byId=new Map(intervals.map(i=>[i.replaced.id,i]));
  const saved=new Map(reviews.map(r=>[r.replacementId,r]));
  const ids=new Set([...intervals.filter(i=>i.status!=="target").map(i=>i.replaced.id),...saved.keys()]);
  return [...ids].map(replacementId=>{
    const review=saved.get(replacementId),candidate=byId.get(replacementId);
    const interval=review&&candidate?.cn!==review.cn?undefined:candidate;
    const status:EvaluationStatus=review?review.state==="cancelled"?"cancelled":
      lifetimeSignature(lifetimeEvidence(interval))!==lifetimeSignature(review.evidence)?"changed":review.state:
      interval?.status==="early"?(isScheduledEarly(interval)?"scheduled":"new"):"invalid";
    return {cn:review?.cn??interval!.cn,replacementId,interval,review,status};
  }).sort((a,b)=>(b.interval?.replaced.date??b.review?.evidence.replaced.date??"").localeCompare(a.interval?.replaced.date??a.review?.evidence.replaced.date??"")||b.replacementId-a.replacementId);
}
export const needsEvaluation=(row:EvaluationRow)=>row.status==="new"||row.status==="open"||row.status==="changed";
export const displayEvidence=(row:EvaluationRow)=>row.review?.evidence??lifetimeEvidence(row.interval);
