import { isRealIsoDate, monthLabel, type ComponentRec, type EventRec, type UnitRec } from "@/lib/engine";
import { formatDate } from "@/lib/format";
import { breakdownEvidence, currentRepeats } from "@/lib/repeat-breakdown";
import { buildLifetimeIntervals } from "@/lib/post-service";
import { psIntervalAt, psActualMilestone, type PsRecord } from "@/lib/ps-planning";

export type KpiPs = Pick<PsRecord,"id"|"cn"|"kind"|"state"|"milestone"|"plannedDate"|"actualDate"|"actualHm"|"sourceEventId"|"actualTargetHm">;
export type KpiBacklog = { id:number;cn:string;component:string;workStatus:"open"|"scheduled"|"done"|"cancelled";procurementStatus:string;targetDate:string|null;qtyNeeded:number;qtyReceived:number;unitName:string };
export type KpiMechanic = {employeeId:number;name:string;eventId:number;nrp?:string};
export type KpiSources = { ps:KpiPs[]|null;backlogs:KpiBacklog[]|null;mechanics:KpiMechanic[]|null };
export const emptyKpiSources:KpiSources={ps:null,backlogs:null,mechanics:null};
export type KpiPeriod = {month:string;start:string;end:string;label:string};
export const kpiNumber=(n:number)=>n.toLocaleString("id-ID",{maximumFractionDigits:1});
const date=(s:string|null|undefined)=>s&&isRealIsoDate(s)?formatDate(s):"—";
const validDate=(s:string|null|undefined):s is string=>!!s&&isRealIsoDate(s);
export function kpiPeriod(month:string,today:string):KpiPeriod {
  const current=today.slice(0,7);
  const key=/^\d{4}-(0[1-9]|1[0-2])$/.test(month)&&isRealIsoDate(month+"-01")&&month<=current?month:current;
  const [y,m]=key.split("-").map(Number);
  const end=new Date(Date.UTC(y,m,0)).toISOString().slice(0,10);
  return {month:key,start:key+"-01",end:end>today?today:end,label:monthLabel(key)};
}
export function kpiMonths(today:string,events:readonly EventRec[],sources:KpiSources):string[]{
  const current=today.slice(0,7), months=new Set<string>([current]);const [y,m]=current.split("-").map(Number);
  for(let i=0;i<12;i++)months.add(new Date(Date.UTC(y,m-1-i,1)).toISOString().slice(0,7));
  const add=(s:string|null)=>{if(validDate(s)&&s<=today)months.add(s.slice(0,7));};
  for(const e of events)add(e.tanggal);
  for(const ps of sources.ps??[]){add(ps.actualDate);add(ps.plannedDate);}
  return [...months].sort((a,b)=>b.localeCompare(a));
}
export type KpiDetailRow={key:string;title:string;cn?:string;meta:string;detail?:string;note?:string;children?:KpiDetailRow[]};
export type KpiKey="psAchievement"|"psDone"|"breakdown"|"repeat"|"lifetime"|"mechanic"|"backlog"|"backlogLate"|"waiting"|"available";
export type OperationalMetric={key:KpiKey;title:string;value:number|null;unit:string;hint:string;definition:string;rows:KpiDetailRow[];rowUnit:string;unavailable?:boolean};
type Input={units:readonly UnitRec[];events:readonly EventRec[];components:readonly ComponentRec[];today:string;month:string;sources:KpiSources};
const num=(v:number|null,unit:string)=>v==null?"—":kpiNumber(v)+" "+unit;
const psTitle=(milestone:number)=>"PS "+(psIntervalAt(milestone)??"—")+" · "+kpiNumber(milestone)+" HM";

/** Current records, scoped by current Master unit Section. No historical
 * snapshots are inferred from mutable plans, backlog status or employee names. */
export function buildOperationalKpis({units,events,components,today,month,sources}:Input){
  const period=kpiPeriod(month,today),allowed=new Set(units.map(u=>u.cn));
  const within=(s:string|null|undefined)=>validDate(s)&&s>=period.start&&s<=period.end;
  const scoped=events.filter(e=>allowed.has(e.cn)&&validDate(e.tanggal)&&e.tanggal<=today);
  const inPeriod=scoped.filter(e=>within(e.tanggal));
  const eventById=new Map(inPeriod.map(e=>[e.id,e]));
  const ps=(sources.ps??[]).filter(p=>allowed.has(p.cn)&&p.kind==="service"&&psIntervalAt(p.milestone)!=null);
  const due=ps.filter(p=>within(p.plannedDate));
  // A covered lower milestone was not separately completed. Retain its
  // scheduled denominator and distinguish catch-up from individual completion.
  const completed=due.filter(p=>p.state==="verified"&&p.actualTargetHm==null&&validDate(p.actualDate)&&p.actualDate<=period.end);
  const covered=due.filter(p=>p.state==="verified"&&p.actualTargetHm!=null&&validDate(p.actualDate)&&p.actualDate<=period.end);
  const onTime=completed.filter(p=>p.actualDate!<=p.plannedDate!);
  const actual=ps.filter(p=>p.state==="verified"&&within(p.actualDate));
  const stateLabel=(p:KpiPs)=>p.state==="verified"?validDate(p.actualDate)&&p.actualDate<=period.end?(p.actualTargetHm!=null?"Tercakup "+psTitle(p.actualTargetHm):p.actualDate<=p.plannedDate!?"Tepat waktu":"Selesai terlambat"):"Selesai setelah periode":p.state==="pending"?"Perlu verifikasi":"Belum selesai";
  const psRow=(p:KpiPs,cohort:boolean):KpiDetailRow=>({key:"ps:"+p.id,cn:p.cn,title:psTitle(cohort?p.milestone:psActualMilestone(p)),meta:"Jadwal "+date(p.plannedDate)+" · Aktual "+date(p.actualDate),detail:"HM aktual "+num(p.actualHm,"HM"),note:cohort?stateLabel(p):p.actualTargetHm!=null?"PS susulan · Jadwal awal "+psTitle(p.milestone):p.plannedDate?"Terverifikasi":"Terverifikasi · Tanpa jadwal"});
  const breakdown=breakdownEvidence(inPeriod,period.end);
  const bdRows=[...breakdown].map(([cn,days])=>({key:"bd:"+cn,cn,title:cn,meta:kpiNumber(days.length)+" hari breakdown",detail:days.map(d=>date(d.date)).join(" · "),note:kpiNumber(days.reduce((n,d)=>n+d.evidence.length,0))+" catatan pekerjaan"})).sort((a,b)=>a.cn.localeCompare(b.cn));
  const repeat=currentRepeats(scoped,period.end);
  const repeatRows=repeat.map(r=>({key:"repeat:"+r.cn,cn:r.cn,title:r.cn,meta:kpiNumber(r.days.length)+" hari breakdown",detail:r.days.map(d=>date(d.date)).join(" · "),note:r.repeatedComponents.join(", ")||"Tidak ada part berulang"}));
  const intervals=buildLifetimeIntervals(events.filter(e=>allowed.has(e.cn)),components,period.end).filter(i=>within(i.replaced.date));
  const valid=intervals.filter(i=>i.status!=="invalid"&&i.percent!=null&&Number.isFinite(i.percent));
  const avg=valid.length?valid.reduce((sum,i)=>sum+i.percent!,0)/valid.length:null;
  const early=valid.filter(i=>i.status==="early").length;
  const lifeRows=intervals.map(i=>({key:"life:"+i.replaced.id,cn:i.cn,title:i.component,meta:date(i.installed.date)+" → "+date(i.replaced.date),detail:i.lifetimeHm===null?i.issue:num(i.lifetimeHm,"HM")+" / "+num(i.targetHm,"HM"),note:i.status==="invalid"?(i.lifetimeHm!==null?"Umur valid · Target HM belum diisi; rasio tidak dihitung":"Tidak dihitung"):num(i.percent,"%")+" dari target Master saat ini"}));
  // Verified identity only: one event per employee. A job shared by two
  // mechanics is two involvements, but only one unique replacement record.
  const mechanics=new Map<number,{name:string;nrp?:string;ids:Set<number>;units:Set<string>}>();
  const verified=new Set<number>();
  for(const link of sources.mechanics??[]){
    const e=eventById.get(link.eventId);
    if(!e||(e.jenis!=="GANTI KOMPONEN"&&!e.problem?.trim()))continue;
    verified.add(e.id);
    let row=mechanics.get(link.employeeId);if(!row)mechanics.set(link.employeeId,row={name:link.name,nrp:link.nrp,ids:new Set(),units:new Set()});
    row.ids.add(e.id);row.units.add(e.cn);
  }
  const mechanicRows=[...mechanics].sort((a,b)=>b[1].ids.size-a[1].ids.size||a[1].name.localeCompare(b[1].name)).map(([id,r])=>({key:"mechanic:"+id,title:r.name,meta:num(r.ids.size,"catatan pekerjaan")+" · "+num(r.units.size,"unit")+(r.nrp?" · NRP "+r.nrp:""),detail:[...r.units].sort().join(", "),children:[...r.ids].map(id=>eventById.get(id)!).sort((a,b)=>b.tanggal.localeCompare(a.tanggal)||b.id-a.id).map(e=>({key:"mechanic-event:"+id+":"+e.id,cn:e.cn,title:e.komponen||e.problem||"Catat HM",meta:date(e.tanggal)+" · "+num(e.hm,"HM"),note:[e.problem,"#"+e.id].filter(Boolean).join(" · ")}))}));
  const workCount=new Set(inPeriod.filter(e=>e.jenis==="GANTI KOMPONEN"||e.problem?.trim()).map(e=>e.id)).size;
  const open=(sources.backlogs??[]).filter(b=>allowed.has(b.cn)&&(b.workStatus==="open"||b.workStatus==="scheduled"));
  const late=open.filter(b=>validDate(b.targetDate)&&b.targetDate<today);
  const waiting=open.filter(b=>b.procurementStatus!=="available");
  const available=open.filter(b=>b.procurementStatus==="available");
  const backlogRows=(rows:KpiBacklog[])=>rows.map(b=>({key:"backlog:"+b.id,cn:b.cn,title:b.component,meta:"#"+b.id+" · Target "+date(b.targetDate),detail:num(b.qtyReceived,b.unitName)+" / "+num(b.qtyNeeded,b.unitName)+" diterima",note:b.procurementStatus==="available"?"Part tersedia":"Part belum lengkap"}));
  const unavailable=(source:unknown)=>source===null;
  const monthly:OperationalMetric[]=[
    {key:"psAchievement",title:"PS selesai | Jadwal",value:sources.ps===null||!due.length?null:completed.length/due.length*100,unit:"%",hint:sources.ps===null?"Data PS belum tersedia":due.length?kpiNumber(completed.length)+"/"+kpiNumber(due.length)+" PS"+(covered.length?" · "+num(covered.length,"PS tercakup"):""):"Belum ada jadwal jatuh tempo",definition:sources.ps===null?"Data Planning PS belum tersedia.":"PS dengan jadwal jatuh tempo pada periode ini. Selesai jika realisasi terverifikasi dengan tanggal aktual hingga akhir periode. Tepat waktu jika tanggal aktual pada/sebelum jadwal. "+num(onTime.length,"PS")+" tepat waktu. Acuan awal tidak dihitung. PS terlewat yang tercakup PS susulan tidak dihitung selesai tersendiri. Bukan status lewat HM saat ini.",rows:due.map(p=>psRow(p,true)),rowUnit:"PS jatuh tempo",unavailable:unavailable(sources.ps)},
    {key:"psDone",title:"PS aktual | Periode",value:sources.ps===null?null:actual.length,unit:"PS",hint:sources.ps===null?"Data PS belum tersedia":"",definition:sources.ps===null?"Data Planning PS belum tersedia.":"Realisasi PS dengan tanggal aktual dalam periode dan status terverifikasi saat ini. "+num(actual.filter(p=>!p.plannedDate).length,"PS tanpa jadwal")+". PS susulan dihitung satu realisasi menurut target PS aktual. Tidak termasuk acuan awal atau menunggu verifikasi.",rows:actual.map(p=>psRow(p,false)),rowUnit:"PS",unavailable:unavailable(sources.ps)},
    {key:"breakdown",title:"Breakdown unschedule",value:bdRows.length,unit:"unit",hint:num([...breakdown.values()].reduce((sum,days)=>sum+days.reduce((n,d)=>n+d.evidence.length,0),0),"catatan pekerjaan"),definition:"Unit unik dengan catatan pekerjaan pada kategori breakdown tidak terencana dalam periode. Hari-unit = satu unit pada satu tanggal; beberapa part pada hari sama dihitung satu. PS rutin tidak termasuk.",rows:bdRows,rowUnit:"unit"},
    {key:"repeat",title:"Breakdown berulang",value:repeatRows.length,unit:"unit",hint:"30 hari",definition:"Unit dengan breakdown tidak terencana pada minimal dua tanggal berbeda dalam 30 hari sampai "+date(period.end)+". PS rutin tidak termasuk.",rows:repeatRows,rowUnit:"unit"},
    {key:"lifetime",title:"Umur part / target",value:avg,unit:"%",hint:valid.length?num(valid.length,"interval"):"Belum ada interval",definition:"Rata-rata persentase umur HM aktual terhadap target HM Master saat ini. Hanya interval ganti berurutan yang dapat dihitung. "+num(early,"interval < target")+"; "+num(intervals.length-valid.length,"interval tidak dihitung")+". Nilai di bawah target bukan otomatis kerusakan.",rows:lifeRows,rowUnit:"interval"},
    {key:"mechanic",title:"Mekanik tercatat",value:sources.mechanics===null?null:mechanics.size,unit:"orang",hint:sources.mechanics===null?"Data verifikasi belum tersedia":num(verified.size,"catatan pekerjaan"),definition:sources.mechanics===null?"Data verifikasi mekanik belum tersedia.":"Identitas mekanik terverifikasi pada catatan pekerjaan periode ini. Satu catatan bersama dihitung sekali pada total, setiap mekanik mendapat satu keterlibatan. "+num(workCount-verified.size,"catatan belum memiliki mekanik terverifikasi")+". Bukan produktivitas per jam.",rows:mechanicRows,rowUnit:"orang",unavailable:unavailable(sources.mechanics)},
  ];
  const backlog:OperationalMetric[]=[
    {key:"backlog",title:"Backlog aktif",value:sources.backlogs===null?null:open.length,unit:"backlog",hint:num(new Set(open.map(b=>b.cn)).size,"unit"),definition:"Backlog yang belum selesai atau dibatalkan saat ini, bukan histori pada periode.",rows:backlogRows(open),rowUnit:"backlog"},
    {key:"backlogLate",title:"Lewat tenggat",value:sources.backlogs===null?null:late.length,unit:"backlog",hint:"",definition:"Backlog aktif dengan tanggal target pekerjaan sebelum hari ini. Tanpa target tidak dihitung lewat tenggat.",rows:backlogRows(late),rowUnit:"backlog"},
    {key:"waiting",title:"Menunggu part",value:sources.backlogs===null?null:waiting.length,unit:"backlog",hint:"",definition:"Backlog aktif dengan pengadaan belum berstatus Part tersedia.",rows:backlogRows(waiting),rowUnit:"backlog"},
    {key:"available",title:"Part tersedia",value:sources.backlogs===null?null:available.length,unit:"backlog",hint:"",definition:"Backlog aktif dengan part berstatus tersedia. Pekerjaan belum dinyatakan selesai.",rows:backlogRows(available),rowUnit:"backlog"},
  ].map(m=>({...m,hint:sources.backlogs===null?"Data backlog belum tersedia":m.hint,unavailable:unavailable(sources.backlogs)})) as OperationalMetric[];
  return {period,monthly,backlog};
}
