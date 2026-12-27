/** Date-only calculations: calendar days (not time-zone shifted timestamps). */
export type EmployeeBiodata = { birthDate:string|null; permitNumber:string|null; permitExpiry:string|null; workLocation:string|null };
export const BIODATA_FIELDS = [
  ["birthDate","Tanggal lahir"], ["permitNumber","Nomor permit"],
  ["permitExpiry","Exp permit"], ["workLocation","Lokasi kerja"],
] as const;
export const EMPTY_BIODATA:EmployeeBiodata = {birthDate:null,permitNumber:null,permitExpiry:null,workLocation:null};
const DAY=86400000;
export function validBiodataDate(value:string):boolean {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<"1900-01-01")return false;
  const t=Date.parse(value+"T00:00:00Z");
  return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===value;
}
export function ageInYears(birthDate:string|null|undefined,today:string):number|null {
  if(!birthDate||!validBiodataDate(birthDate)||!validBiodataDate(today)||birthDate>today)return null;
  return Number(today.slice(0,4))-Number(birthDate.slice(0,4))-(today.slice(5)<birthDate.slice(5)?1:0);
}
export function planMcu(permitExpiry:string|null|undefined):string|null {
  if(!permitExpiry||!validBiodataDate(permitExpiry))return null;
  return new Date(Date.parse(permitExpiry+"T00:00:00Z")-70*DAY).toISOString().slice(0,10);
}
/** Signed calendar days until the permit expiry: zero today, negative after expiry. */
export function permitDaysRemaining(expiry:string|null|undefined,today:string):number|null {
  if(!expiry||!validBiodataDate(expiry)||!validBiodataDate(today))return null;
  return (Date.parse(expiry+"T00:00:00Z")-Date.parse(today+"T00:00:00Z"))/DAY;
}
export function permitCountdownLabel(expiry:string|null|undefined,today:string):string {
  const days=permitDaysRemaining(expiry,today);
  if(days==null)return "Exp belum diisi";
  if(days===0)return "Berakhir hari ini";
  return days>0?`Sisa ${days.toLocaleString("id-ID")} hari`:`Lewat ${(-days).toLocaleString("id-ID")} hari`;
}
export function normalizeBiodata(input?:Partial<EmployeeBiodata>|null):EmployeeBiodata {
  return {birthDate:input?.birthDate?.trim()||null, permitNumber:input?.permitNumber?.trim()||null,
    permitExpiry:input?.permitExpiry?.trim()||null,workLocation:input?.workLocation?.trim()||null};
}
export function biodataIssue(input:Partial<EmployeeBiodata>|undefined,today:string):string|null {
  const b=normalizeBiodata(input);
  if(b.birthDate&&(!validBiodataDate(b.birthDate)||b.birthDate>today))return "Tanggal lahir tidak valid atau masih di depan.";
  if(b.permitExpiry&&!validBiodataDate(b.permitExpiry))return "Exp permit tidak valid.";
  if((b.permitNumber?.length??0)>80)return "Nomor permit maksimal 80 karakter.";
  if((b.workLocation?.length??0)>160)return "Lokasi kerja maksimal 160 karakter.";
  return null;
}
/** Import blanks preserve previous values; explicit edit (null) may clear them. */
export function mergeBiodata(before?:Partial<EmployeeBiodata>|null,patch?:Partial<EmployeeBiodata>|null,preserveBlank=false):EmployeeBiodata {
  const a=normalizeBiodata(before),b=normalizeBiodata(patch);
  for(const [k] of BIODATA_FIELDS)if(patch&&Object.hasOwn(patch,k)&&(!preserveBlank||b[k]!=null))a[k]=b[k];
  return a;
}
export function changedBiodataFields(before?:Partial<EmployeeBiodata>|null,after?:Partial<EmployeeBiodata>|null) {
  const a=normalizeBiodata(before),b=normalizeBiodata(after);
  return BIODATA_FIELDS.filter(([k])=>a[k]!==b[k]).map(([k,label])=>({key:k,label,before:a[k],after:b[k]}));
}
export type PermitStatus="missing"|"expired"|"today"|"mcu"|"upcoming";
export function permitStatus(expiry:string|null|undefined,today:string):PermitStatus {
  if(!expiry||!validBiodataDate(expiry))return "missing";
  if(expiry<today)return "expired";
  if(expiry===today)return "today";
  return planMcu(expiry)!<=today?"mcu":"upcoming";
}
export const PERMIT_STATUS_LABEL:Record<PermitStatus,string>={missing:"Exp belum diisi",expired:"Permit kedaluwarsa",today:"Permit berakhir hari ini",mcu:"Plan MCU tiba",upcoming:"Plan MCU mendatang"};
