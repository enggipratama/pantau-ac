/** Keep Section names as entered, with the same whitespace normalization used
 * by master saves. An uncontrolled DOM input is authoritative at submission. */
export const SECTION_MAX_LENGTH=120;
export function normalizeUnitSection(value:string):string{return value.trim().replace(/\s+/g," ");}
export function readUnitSection(form:FormData):{ok:true;value:string}|{ok:false;message:string}{
  const raw=form.get("section");
  if(typeof raw!=="string")return {ok:false,message:"Section tidak terbaca. Isi ulang Section."};
  if(raw.length>SECTION_MAX_LENGTH)return {ok:false,message:"Section maksimal 120 karakter."};
  return {ok:true,value:normalizeUnitSection(raw)};
}
