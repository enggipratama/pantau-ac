import type { CategoryRec, ComponentRec, ProblemRec, UnitRec } from "./engine.ts";
import { categoryNameKey, resolveUnitCategory } from "./category-integrity.ts";
import { correctedPartName, correctedWorkName, masterRenameCollision, masterSpellingKey } from "./master-spelling.ts";

export const newWorkCategoryIssue=(available:boolean,isNew:boolean,code:string|null|undefined):string|null=>
  available&&isNew&&!code?"Kategori pekerjaan wajib untuk data baru. Pilih kategori di Master site ini.":null;

export type MasterAuditFinding = {
  key: string;
  tab: "unit" | "komponen" | "problem";
  identity: string;
  label: string;
  detail: string;
};

/** Equal labels can be displayed once without rewriting stored equipment type. */
export function distinctEquipmentType(eqType:string, category:string):string {
  return categoryNameKey(eqType)===categoryNameKey(category) ? "" : eqType.trim();
}

/** PS 2000 exact aliases only. Never group a distinct task like PS 2000 - BACKLOG. */
const ps2000Names=new Set(["PS4","PS2000","PS4(2000HM)"]);
const isPs2000Name=(name:string) => ps2000Names.has(masterSpellingKey(name).replace(/\s+/g,""));

/** Read-only, one site's actual master records. No occurrence is invented:
 * TE is a user-reported review candidate, not a globally invalid Section. */
export function auditMasterData({units,components,problems,categories,workCategoryAvailable}:{
  units:readonly UnitRec[];components:readonly ComponentRec[];problems:readonly ProblemRec[];
  categories:readonly CategoryRec[];workCategoryAvailable:boolean;
}):MasterAuditFinding[]{
  const findings:MasterAuditFinding[]=[];
  const add=(tab:MasterAuditFinding["tab"],identity:string,code:string,label:string,detail:string)=>{
    findings.push({key:JSON.stringify([tab,identity,code]),tab,identity,label,detail});
  };
  for(const u of units){
    if(categoryNameKey(u.section)==="TE")
      add("unit",u.cn,"section-te","Tinjau Section TE","Konfirmasi Section yang benar pada site ini. TE belum diubah.");
    if(u.status==="Aktif"&&!categories.some(c=>c.nama===u.kategori)){
      const match=resolveUnitCategory(u.kategori,categories);
      add("unit",u.cn,"category","Kategori perlu dilengkapi",match.name?`Pilih kategori Master: ${match.name}.`:"Pilih atau tambahkan kategori di Master site ini.");
    }
  }
  for(const part of components){
    const corrected=correctedPartName(part.nama);
    if(masterSpellingKey(corrected)!==masterSpellingKey(part.nama)){
      const collision=masterRenameCollision(corrected,components.filter(c=>c.id!==part.id),"part");
      add("komponen",part.nama,"spelling","Tinjau ejaan part",collision?`Saran: ${corrected}. Nama terkait sudah ada (${collision}); jangan gabungkan tanpa verifikasi.`:`Saran ejaan: ${corrected}. Gunakan Ubah untuk memperbaiki nama; riwayat tetap terkait.`);
    }
  }
  const ps2000=problems.filter(p=>isPs2000Name(p.nama));
  for(const job of problems){
    const corrected=correctedWorkName(job.nama);
    if(masterSpellingKey(corrected)!==masterSpellingKey(job.nama))
      add("problem",job.nama,"spelling","Tinjau ejaan pekerjaan",`Saran: ${corrected}. Periksa Master sebelum mengubah nama.`);
    if(ps2000.length>1&&isPs2000Name(job.nama))
      add("problem",job.nama,"ps2000","Nama PS 2000 beririsan",`Nama terkait: ${ps2000.filter(p=>p.id!==job.id).map(p=>p.nama).join(", ")}. Verifikasi pekerjaan dan riwayat masing-masing; tidak digabung otomatis.`);
    if(workCategoryAvailable&&!job.workCategory)
      add("problem",job.nama,"unmapped","Pekerjaan belum berkategori","Pilih kategori pekerjaan yang sesuai dengan alur site ini; jangan menebak berdasarkan nama.");
  }
  return findings;
}
