/** Only explicitly recognised spelling corrections. These are not fuzzy
 * identity matching, and must never silently merge master records. */
const partCorrections: Record<string,string> = {
  "EXPANTION VALVE":"EXPANSION VALVE",
  "IDLE PULLY":"IDLER PULLEY",
  "IDLE PULLEY":"IDLER PULLEY",
};
const workCorrections: Record<string,string> = {
  "SCHEDULE OVERHOUL":"SCHEDULED OVERHAUL",
  "SCHEDULE OVERHAUL":"SCHEDULED OVERHAUL",
};
export const masterSpellingKey = (v:string) => v.trim().replace(/\s+/g," ").toUpperCase();
function corrected(name:string,known:Record<string,string>):string {
  return known[masterSpellingKey(name)]??name;
}
export const correctedPartName=(name:string)=>corrected(name,partCorrections);
export const correctedWorkName=(name:string)=>corrected(name,workCorrections);

/** Admin must choose an actual rename; title/display helper preserves exact
 * stored identifiers when no known correction applies. */
export function masterRenameCollision(name:string, others:readonly {nama:string}[], kind:"part"|"work"|"category"="category"):string|null {
  const fix=kind==="part"?correctedPartName:kind==="work"?correctedWorkName:(value:string)=>value;
  const key=masterSpellingKey(fix(name));
  return others.find(row=>masterSpellingKey(fix(row.nama))===key)?.nama??null;
}
