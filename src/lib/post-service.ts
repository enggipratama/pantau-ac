import { isRealIsoDate, type EventRec, type ComponentRec } from "@/lib/engine";
import { classifyWork, type WorkClassification } from "@/lib/repeat-breakdown";
import { inferBuiltinWorkCategory, type WorkCategory } from "@/lib/work-category";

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
const validHm=(hm:number|null):hm is number=>hm!=null&&Number.isFinite(hm)&&hm>=0;
const reading=(e:EventRec):LifetimeReading=>({id:e.id,date:e.tanggal,hm:e.hm,work:e.problem?.trim()??"",...(e.workCategory!==undefined?{workCategory:e.workCategory}:{})});
const order=(a:EventRec,b:EventRec)=>a.tanggal.localeCompare(b.tanggal)||a.id-b.id;

/**
 * Actual lifetime ends at the *next* recorded replacement of the same component on
 * the same unit. Never skip a missing-HM or duplicate-date replacement to invent
 * an interval. A missing first installation isn't a completed lifetime.
 */
export function buildLifetimeIntervals(events:readonly EventRec[],components:readonly Pick<ComponentRec,"nama"|"spoHm">[],today:string):LifetimeInterval[]{
  const groups=new Map<string,EventRec[]>(),unitHm=new Map<string,Map<string,Set<number>>>();
  const targets=new Map(components.map(c=>[c.nama.trim(),c.spoHm]));
  const seen=new Set<number>();
  for(const e of events){
    if(seen.has(e.id))continue;seen.add(e.id);
    if(isRealIsoDate(e.tanggal)&&e.tanggal<=today&&validHm(e.hm)){
      let dates=unitHm.get(e.cn);if(!dates)unitHm.set(e.cn,dates=new Map());
      let hms=dates.get(e.tanggal);if(!hms)dates.set(e.tanggal,hms=new Set());hms.add(e.hm);
    }
    if(e.jenis!=="GANTI KOMPONEN"||!e.komponen?.trim()||(isRealIsoDate(e.tanggal)&&e.tanggal>today))continue;
    const key=JSON.stringify([e.cn,e.komponen.trim()]);
    let list=groups.get(key);if(!list)groups.set(key,list=[]);list.push(e);
  }
  // Mark only dates with conflicting readings or backward transitions. A reset
  // outside the evaluated installed-to-replaced interval does not invalidate it.
  const meterIssues=new Map<string,{date:string;previous:string|null}[]>();
  for(const [cn,dates] of unitHm){
    const issues:{date:string;previous:string|null}[]=[];let prev:{date:string;max:number}|undefined;
    for(const [date,hms] of [...dates].sort(([a],[b])=>a.localeCompare(b))){
      if(hms.size>1)issues.push({date,previous:null});
      const min=Math.min(...hms),max=Math.max(...hms);
      if(prev&&min<prev.max)issues.push({date,previous:prev.date});
      prev={date,max};
    }
    meterIssues.set(cn,issues);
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
      else if((meterIssues.get(b.cn)??[]).some(x=>x.date>=a.tanggal&&x.date<=b.tanggal&&(x.previous==null||x.previous>=a.tanggal)))issue="HM unit tidak konsisten";
      const lifetimeHm=!issue&&validHm(a.hm)&&validHm(b.hm)?b.hm-a.hm:null;
      if(!issue&&targetHm==null)issue="Target HM belum diisi";
      const percent=lifetimeHm!=null&&targetHm!=null?lifetimeHm/targetHm*100:null;
      result.push({cn:b.cn,component,installed:reading(a),replaced:reading(b),targetHm,lifetimeHm,percent,work:classifyWork(b),
        status:issue?"invalid":lifetimeHm!<targetHm!?"early":"target",issue});
    }
  }
  return result.sort((a,b)=>b.replaced.date.localeCompare(a.replaced.date)||b.replaced.id-a.replaced.id);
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
