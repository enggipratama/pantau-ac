import { isRealIsoDate, type CategoryRec, type EventRec, type UnitRec } from "@/lib/engine";
import { dateIssue, hmIssues } from "@/lib/import-plan";
import { scanHmQuality, hmIssueInInterval } from "@/lib/hm-quality";

/** PS4 covers PS3, PS2 and PS1 at the 2,000 HM milestone. */
export const PS_INTERVALS = [250, 500, 1000, 2000] as const;
export type PsInterval = typeof PS_INTERVALS[number];
export function psIntervalAt(hm: number): PsInterval | null {
  if (!Number.isInteger(hm) || hm < 250 || hm % 250 !== 0 || hm > 999999750) return null;
  return hm % 2000 === 0 ? 2000 : hm % 1000 === 0 ? 1000 : hm % 500 === 0 ? 500 : 250;
}
/** A higher-tier service may cover missed smaller services in this one
 * nominal cycle only. Actual HM by itself is never permission to skip. */
export function psCatchUpTargets(next:number|null,actualHm:number|null):number[]{
  const nextTier=next==null?null:psIntervalAt(next);
  if(next==null||nextTier==null||!validHm(actualHm)||actualHm<=next)return [];
  const targets:number[]=[];
  let highestMissed=nextTier;
  // A PS2000 spans at most 8 consecutive nominal milestones; no equal or
  // larger missed service can be claimed covered by a later, smaller one.
  for(let target=next+250;target<=actualHm&&target-next<2000;target+=250){
    const tier=psIntervalAt(target);
    if(tier==null)break;
    if(tier>highestMissed)targets.push(target);
    highestMissed=Math.max(highestMissed,tier) as PsInterval;
    if(highestMissed===2000)break;
  }
  return targets;
}
export function psCatchUpCovered(next:number,target:number):number[]{
  if(!psCatchUpTargets(next,target).includes(target))return [];
  return Array.from({length:(target-next)/250},(_,i)=>next+i*250);
}
/** Verified actual target is separate from original scheduled nominal HM. */
export function psActualMilestone(record:{milestone:number;actualTargetHm?:number|null}):number{
  return record.actualTargetHm??record.milestone;
}
export function psFromWork(work: string | null): PsInterval | null {
  const n = /^PS\s+(250|500|1000|2000)$/i.exec((work ?? "").trim());
  return n ? Number(n[1]) as PsInterval : null;
}
/** Suggest only; the planner must confirm the nominal milestone, not simply use actual HM. */
export function psFromEvent(event:Pick<EventRec,"jenis"|"problem"|"workCategory">):PsInterval|null{
  if(!event.problem?.trim()||/\bBACKLOG\b/i.test(event.problem))return null;
  return event.workCategory!==undefined?event.workCategory?.psInterval??null:psFromWork(event.problem);
}
/** Evidence must identify the actual service category and the same reading.
 * A pure HM update, BACKLOG, or another unit's event cannot prove catch-up. */
export function psCatchUpEvidenceMatches(event:EventRec|null|undefined,cn:string,date:string,hm:number,target:number):boolean{
  const tier=psIntervalAt(target);
  return !!event&&tier!=null&&event.cn===cn&&event.tanggal===date&&event.hm===hm&&psFromEvent(event)===tier;
}
export function suggestMilestone(actual: number, ps: PsInterval): number | null {
  if (!Number.isInteger(actual) || actual < 0) return null;
  const center = Math.round(actual / 250);
  const candidates = Array.from({length:17},(_,i)=>(center-8+i)*250).filter(n=>psIntervalAt(n)===ps);
  return candidates.sort((a,b)=>Math.abs(a-actual)-Math.abs(b-actual)||a-b)[0] ?? null;
}
export const PS_BASELINE_BATCH_LIMIT=50;
export type PsBaselineProposal={cn:string;sourceEventId:number;actualDate:string;actualHm:number;milestone:number};

/** Only propose from the latest explicit PS history. Ambiguous dates, HM or
 * a nominal milestone >=125 HM away require the existing individual review. */
export function proposePsBaseline(cn:string,events:readonly EventRec[],today:string):PsBaselineProposal|null {
  const unitEvents=events.filter(e=>e.cn===cn);
  const psEvents=unitEvents.filter(e=>psFromEvent(e)!=null);
  if(psEvents.some(e=>!isRealIsoDate(e.tanggal)))return null;
  const latest=psEvents.filter(e=>e.tanggal<=today).sort((a,b)=>b.tanggal.localeCompare(a.tanggal)||b.id-a.id)[0];
  if(!latest||!validHm(latest.hm)||!Number.isSafeInteger(latest.id)||latest.id<=0)return null;
  if(unitEvents.some(e=>e!==latest&&hasPsHistoryHint(e)&&psFromEvent(e)==null&&!/\bBACKLOG\b/i.test(e.problem??"")&&(!isRealIsoDate(e.tanggal)||e.tanggal>=latest.tanggal)))return null;
  const ps=psFromEvent(latest)!;
  const sameDay=psEvents.filter(e=>e.tanggal===latest.tanggal);
  if(sameDay.some(e=>!validHm(e.hm)||e.hm!==latest.hm||psFromEvent(e)!==ps))return null;
  if(hmIssues(unitEvents,latest.tanggal,latest.hm)||
    hmIssueInInterval(scanHmQuality(unitEvents,today).get(cn),"1900-01-01",latest.tanggal))return null;
  const milestone=suggestMilestone(latest.hm,ps);
  if(milestone==null||Math.abs(milestone-latest.hm)>=125)return null;
  return {cn,sourceEventId:latest.id,actualDate:latest.tanggal,actualHm:latest.hm,milestone};
}
/** Show what history actually exists without treating a non-PS activity as
 * an empty unit or an ambiguous PS entry as a completed service. */
export type PsBaselineHistoryState="proposal"|"check-ps"|"no-ps"|"check-history"|"empty";
export const PS_BASELINE_HISTORY_LABEL:Record<Exclude<PsBaselineHistoryState,"proposal">,string>={
  "check-ps":"Cek riwayat PS",
  "no-ps":"Belum ada catatan PS",
  "check-history":"Cek riwayat HM/part",
  "empty":"Belum ada riwayat HM/part",
};
function hasPsHistoryHint(event:EventRec):boolean{
  return Boolean(event.problem?.trim())&&(psFromEvent(event)!=null||event.workCategory?.psInterval!=null||/\bPS(?=\s|[-./(]|\d|$)|\bPERIODIC\s+SERVICE\b/i.test(event.problem??""));
}
export function psBaselineHistoryState(events:readonly EventRec[],today:string,proposal:PsBaselineProposal|null):PsBaselineHistoryState{
  if(proposal)return "proposal";
  if(events.some(hasPsHistoryHint))return "check-ps";
  if(events.some(e=>isRealIsoDate(e.tanggal)&&e.tanggal<=today&&(e.jenis==="UPDATE HM"?validHm(e.hm):e.jenis==="GANTI KOMPONEN"&&Boolean(e.komponen?.trim()))))return "no-ps";
  return events.length?"check-history":"empty";
}

/** A draft is only a preview. Compute the next fixed nominal milestone and
 * compare it with the most recent reliable actual meter (never a forecast).
 * The submitted realization must also agree with the unit's stored readings. */
export function previewPsBaseline({nominal,actualHm,actualDate,latestHm,latestDate,today,hmIssue,events}:{
  nominal:number|null;actualHm:number|null;actualDate:string;latestHm:number|null;latestDate:string|null;today:string;
  hmIssue:string|null;events:readonly EventRec[];
}):{last:number;lastInterval:PsInterval|null;next:number|null;nextInterval:PsInterval|null;remaining:number|null;basisHm:number|null;basisDate:string|null;basis:"latest"|"draft"|null;issue:string|null}|null{
  if(nominal==null||(nominal!==0&&psIntervalAt(nominal)==null))return null;
  const nextInterval=psIntervalAt(nominal+250),next=nextInterval!=null?nominal+250:null;
  let issue=hmIssue,basisHm:number|null=null,basisDate:string|null=null,basis:"latest"|"draft"|null=null;
  if(!issue&&actualHm!=null){
    issue=!validHm(actualHm)?"HM aktual tidak valid":nominal===0&&actualHm!==0?"Awal unit harus HM aktual 0":dateIssue(actualDate,today)||hmIssues([...events],actualDate,actualHm);
    if(!issue){basisHm=actualHm;basisDate=actualDate;basis="draft";}
  }
  if(!issue&&validHm(latestHm)&&latestDate&&isRealIsoDate(latestDate)&&latestDate<=today&&(!basisDate||latestDate>=basisDate)){
    basisHm=latestHm;basisDate=latestDate;basis="latest";
  }
  if(issue){basisHm=null;basisDate=null;basis=null;}
  return {last:nominal,lastInterval:psIntervalAt(nominal),next,nextInterval,remaining:next!=null&&basisHm!=null?next-basisHm:null,basisHm,basisDate,basis,issue};
}
export function samePsBaselineProposal(a:PsBaselineProposal|null,b:PsBaselineProposal):boolean {
  return Boolean(a&&a.cn===b.cn&&a.sourceEventId===b.sourceEventId&&a.actualDate===b.actualDate&&a.actualHm===b.actualHm&&a.milestone===b.milestone);
}
export type PsRecord = {
  id:number; cn:string; milestone:number; kind:"baseline"|"service"; state:"planned"|"pending"|"verified";
  plannedDate:string|null; assignedEmployeeId:number|null; assignedEmployeeIds?:number[]; assignedName:string;
  actualDate:string|null; actualHm:number|null; actualMechanicName:string; actualEmployeeId:number|null; actualEmployeeIds?:number[];
  sourceEventId:number|null; note:string; actualTargetHm?:number|null; catchUpReason?:string; returnReason?:string; verifiedAt:string|null; verifiedByName:string|null;
};
/** Save needs at least one real planning input; clearing an existing plan is
 * an explicit separate action, never inferred from an empty form. */
export function psScheduleIssue(hasPlan:boolean,plannedDate:string|null,employeeId:number|null,clearPlan=false):string|null{
  if(clearPlan){
    if(!hasPlan)return "Tidak ada rencana yang dapat dihapus.";
    if(plannedDate!=null||employeeId!=null)return "Hapus rencana memerlukan tanggal dan mekanik kosong.";
    return null;
  }
  if(!plannedDate&&employeeId==null)return hasPlan?"Gunakan Hapus rencana untuk mengosongkan jadwal.":"Isi tanggal atau mekanik rencana sebelum menyimpan.";
  return null;
}
export type PsAvgSource="unit"|"category"|"unavailable";
export const PS_AVG_SOURCE_LABEL:Record<PsAvgSource,string>={unit:"Unit (manual)",category:"Kategori",unavailable:"Belum ada acuan"};
export type PsStatus = "baseline"|"hm"|"overdue"|"due"|"upcoming"|"pending";
export const PS_STATUS_LABEL:Record<PsStatus,string>={baseline:"Acuan PS kosong",hm:"Cek HM",overdue:"Lewat HM",due:"Jatuh tempo",upcoming:"Belum jatuh tempo",pending:"Perlu verifikasi"};
export type PsRow = {
  unit:UnitRec; history:PsRecord[]; last:PsRecord|null; next:number|null; interval:PsInterval|null;
  plan:PsRecord|null; hm:number|null; hmDate:string|null; remaining:number|null; avg:number|null; avgSource:PsAvgSource;
  estimate:string|null; status:PsStatus; estimatedPast:boolean; candidate:EventRec|null; baselineProposal:PsBaselineProposal|null; baselineHistoryState:PsBaselineHistoryState; hmIssue:string|null;
};
const validHm = (v:number|null):v is number => v!=null && Number.isInteger(v) && v>=0 && v<=999999999;
const days = (from:string,to:string)=>Math.round((Date.parse(to+"T00:00:00Z")-Date.parse(from+"T00:00:00Z"))/86400000);
function addDays(date:string, count:number) {
  const at=Date.parse(date+"T00:00:00Z")+count*86400000;
  return Number.isFinite(at)&&at<=Date.parse("9999-12-31T00:00:00Z")?new Date(at).toISOString().slice(0,10):null;
}
export function buildPsRows(units:UnitRec[],categories:CategoryRec[],events:EventRec[],records:PsRecord[],today:string):PsRow[] {
  const eventMap=new Map<string,EventRec[]>(),recordMap=new Map<string,PsRecord[]>();
  for(const e of events) { const list=eventMap.get(e.cn)??[];list.push(e);eventMap.set(e.cn,list); }
  for(const r of records) {const list=recordMap.get(r.cn)??[];list.push(r);recordMap.set(r.cn,list);}
  const categoryAvg=new Map(categories.map(c=>[c.nama,c.avgHmHari]));
  return units.filter(u=>u.status==="Aktif").map(unit=>{
    const history=(recordMap.get(unit.cn)??[]).slice().sort((a,b)=>b.milestone-a.milestone);
    const last=history.find(r=>r.state==="verified")??null;
    const next=last&&psIntervalAt(psActualMilestone(last)+250)?psActualMilestone(last)+250:null;
    const plan=history.find(r=>r.state!=="verified")??null;
    const unitEvents=eventMap.get(unit.cn)??[];
    const readings=unitEvents.filter(e=>validHm(e.hm)&&isRealIsoDate(e.tanggal)&&e.tanggal<=today).sort((a,b)=>b.tanggal.localeCompare(a.tanggal)||(b.hm??0)-(a.hm??0)||b.id-a.id);
    const latest=readings[0];
    const hm=latest?.hm??null,hmDate=latest?.tanggal??null;
    const candidate=readings.find(e=>psFromEvent(e)!=null)??null;
    const override=unit.avgOverride;
    const usesOverride=override!=null&&Number.isFinite(override)&&override>0&&override<=24;
    const acuan=usesOverride?override:categoryAvg.get(unit.kategori)??null;
    const avg=acuan!=null&&Number.isFinite(acuan)&&acuan>0&&acuan<=24?acuan:null;
    const avgSource:PsAvgSource=avg==null?"unavailable":usesOverride?"unit":"category";
    let hmIssue:string|null=null;
    // An existing verified PS remains history. Its subsequent meter trajectory
    // must be credible before calculating remaining HM, overdue or a date.
    const anomaly=hmIssueInInterval(scanHmQuality(unitEvents,today).get(unit.cn),last?.actualDate??"1900-01-01",today);
    if(anomaly)hmIssue=anomaly.code==="drop"?"HM turun dari riwayat":anomaly.code==="conflict"?"HM tanggal sama berbeda":anomaly.label+": "+anomaly.detail;
    else if(latest&&readings.some(e=>e.tanggal<latest.tanggal&&e.hm!>latest.hm!)) hmIssue="HM turun dari riwayat";
    else if(latest&&readings.some(e=>e.tanggal===latest.tanggal&&e.hm!==latest.hm)) hmIssue="HM tanggal sama berbeda";
    else if(last&&(!latest||latest.tanggal<last.actualDate!||latest.hm!<last.actualHm!)) hmIssue="HM belum sesuai PS terakhir";
    const remaining=next!=null&&hm!=null&&!hmIssue?next-hm:null;
    // Never use a forecast to claim overdue. Only actual HM confirms the due state.
    const estimate=remaining!=null&&remaining>0&&hmDate&&avg?addDays(hmDate,Math.ceil(remaining/avg)):null;
    const estimatedPast=estimate!=null&&estimate<=today;
    const status:PsStatus=plan?.state==="pending"?"pending":!last?"baseline":hmIssue||remaining==null?"hm":remaining<0?"overdue":remaining===0?"due":!hmDate||days(hmDate,today)>7||estimatedPast?"hm":"upcoming";
    const baselineProposal=history.length===0&&!hmIssue?proposePsBaseline(unit.cn,unitEvents,today):null;
    const baselineHistoryState=psBaselineHistoryState(unitEvents,today,baselineProposal);
    return {unit,history,last,next,baselineProposal,baselineHistoryState,interval:next!=null?psIntervalAt(next):null,plan,hm,hmDate,remaining,avg,avgSource,estimate,status,estimatedPast,candidate:hmIssue?null:candidate,hmIssue};
  });
}
