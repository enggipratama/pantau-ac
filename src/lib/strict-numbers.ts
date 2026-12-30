export type StrictNumber = {kind:"empty"|"invalid";value:null}|{kind:"valid";value:number};
type IntegerOptions = {min?:number;max?:number;allowGroupedThousands?:boolean};

export const MAX_WHOLE_HM=10_000_000;
export const WHOLE_HM_MESSAGE="HM harus bilangan bulat 0–10.000.000 (tanpa tanda minus atau desimal).";

/** Never remove punctuation to repair invalid input. Excel can opt in to
 * Indonesian thousands notation, after validating every grouping first. */
export function parseStrictInteger(raw: unknown,{min=0,max=Number.MAX_SAFE_INTEGER,allowGroupedThousands=false}:IntegerOptions={}):StrictNumber {
  if(raw==null)return {kind:"empty",value:null};
  let value:number;
  if(typeof raw==="number") {
    value=raw;
  } else if(typeof raw==="string"){
    const text=raw.trim();
    if(text==="")return {kind:"empty",value:null};
    if(/^\d+$/.test(text))value=Number(text);
    else if(allowGroupedThousands&&/^[1-9]\d{0,2}(?:\.\d{3})+$/.test(text))value=Number(text.replace(/\./g,""));
    else return {kind:"invalid",value:null};
  }else return {kind:"invalid",value:null};
  if(!Number.isSafeInteger(value)||value<min||value>max)return {kind:"invalid",value:null};
  return {kind:"valid",value};
}
export function parseWholeHm(raw:unknown,allowGroupedThousands=false){
  return parseStrictInteger(raw,{min:0,max:MAX_WHOLE_HM,allowGroupedThousands});
}

/** Server-side write policy: true blank is distinct from a valid 0 HM. */
export function missingHmIssue(jenis:"GANTI KOMPONEN"|"UPDATE HM",hm:number|null,acknowledged:boolean,previousHm?:number|null):string|null{
  if(hm!=null)return null;
  if(previousHm===null)return null; // Existing incomplete history can be corrected without inventing a meter reading.
  if(jenis==="UPDATE HM")return "Catatan angka HM wajib diisi.";
  return acknowledged?null:"Konfirmasi catatan ganti tanpa HM. Umur dan jadwal part belum bisa dihitung.";
}
