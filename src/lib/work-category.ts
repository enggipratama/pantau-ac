import { resolveWorkName } from "./work-name-alias.ts";
/** Work classification is separate from the unit's EQ category and HM/hari. */
export type WorkBehavior="scheduled"|"breakdown";
export type WorkPsInterval=250|500|1000|2000;
export type WorkCategory={code:string;label:string;behavior:WorkBehavior;psInterval:WorkPsInterval|null;builtin:boolean};
const base=(code:string,label:string,behavior:WorkBehavior,psInterval:WorkPsInterval|null=null):WorkCategory=>({code,label,behavior,psInterval,builtin:true});
export const BUILTIN_WORK_CATEGORIES:readonly WorkCategory[]=Object.freeze([
  base("ps250","PS 250","scheduled",250),
  base("ps500","PS 500","scheduled",500),
  base("ps1000","PS 1000","scheduled",1000),
  base("ps2000","PS 2000","scheduled",2000),
  base("goh","GOH","scheduled"),
  base("breakdown-schedule","Breakdown Schedule","scheduled"),
  base("breakdown-unschedule","Breakdown Unschedule","breakdown"),
  base("pi","Periodic Inspection","scheduled"),
]);
export const WORK_BEHAVIOR_LABEL:Record<WorkBehavior,string>={scheduled:"Terjadwal",breakdown:"Breakdown tidak terencana"};
const normalize=(s:string|null|undefined)=>(s??"").trim().toUpperCase().replace(/\s+/g," ");
export const workCategoryKey=normalize;
const builtinByCode=new Map(BUILTIN_WORK_CATEGORIES.map(c=>[c.code,c]));
export const getBuiltinWorkCategory=(code:string)=>builtinByCode.get(code)??null;
const BREAKDOWN=new Set(["AC PANAS","AC TIDAK DINGIN","AC KURANG DINGIN","AC TIDAK BERFUNGSI","AC BOCOR","AC BUNYI","BOCOR","BUNYI","BUS","BREAKDOWN","BREAKDOWN UNSCHEDULE","BREAKDOWN UNSCHEDULED","UNSCHEDULED BREAKDOWN","UNSCHEDULE BREAKDOWN","KERUSAKAN AC"]);
const SCHEDULED_LEGACY=new Set(["SCHEDULE","SCH OVH","SCHEDULE SERVICE","SERVICE RUTIN","PREVENTIVE SERVICE"]);
export function inferBuiltinWorkCategory(name:string|null|undefined):WorkCategory|null {
  const label=normalize(name);
  // Standard long names (PS 1 (250 HM), GOH, PI) share the same narrow alias
  // rules as import. Explicit per-site assignments still take precedence.
  const alias=resolveWorkName(label,["PS 250","PS 500","PS 1000","PS 2000","GOH","PI"]).name;
  if(alias)return getBuiltinWorkCategory(alias.startsWith("PS ")?"ps"+alias.slice(3):alias.toLowerCase());
  const ps=/^PS\s*(250|500|1000|2000|[1-4])(?:\s*[-–].*)?$/.exec(label);
  if(ps){const n=Number(ps[1]);return getBuiltinWorkCategory("ps"+([250,500,1000,2000][n-1]??n));}
  if(BREAKDOWN.has(label))return getBuiltinWorkCategory("breakdown-unschedule");
  if(["BREAKDOWN SCHEDULE","BREAKDOWN SCHEDULED","SCHEDULED BREAKDOWN","SCHEDULE BREAKDOWN"].includes(label))return getBuiltinWorkCategory("breakdown-schedule");
  if(["GOH","GENERAL OVERHAUL","GENERAL OVERHOUL"].includes(label))return getBuiltinWorkCategory("goh");
  if(["PI","PERIODIC INSPECTION","PERIODICAL INSPECTION"].includes(label))return getBuiltinWorkCategory("pi");
  return null;
}
/** Preserve the old non-breakdown behavior for legacy snapshots without an assignment. */
export function legacyWorkBehavior(name:string|null|undefined):WorkBehavior|null {
  return inferBuiltinWorkCategory(name)?.behavior??(SCHEDULED_LEGACY.has(normalize(name))?"scheduled":null);
}
export function resolveWorkCategory(name:string,code:string|null|undefined,categories:readonly WorkCategory[]):WorkCategory|null {
  // Do not silently fall back when a stored code is missing/corrupt.
  return code?categories.find(c=>c.code===code)??null:inferBuiltinWorkCategory(name);
}
export function workCategoryByLabel(label:string,categories:readonly WorkCategory[]):WorkCategory|null {
  const key=normalize(label);return categories.find(c=>normalize(c.label)===key)??null;
}
export const isBuiltinWorkCategory=(code:string)=>builtinByCode.has(code);
