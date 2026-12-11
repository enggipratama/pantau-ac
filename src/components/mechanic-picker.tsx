import { useEffect, useMemo, useState } from "react";
import { Check, Search, X } from "lucide-react";
import { getEmployees } from "@/lib/api";
import { useSiteKode } from "@/lib/role";

type Employee = { id:number; nrp:string; name:string; jobTitle:string; status:string; siteActive:boolean };
function names(raw:string){return [...new Map(raw.split(",").map(n=>n.trim().replace(/\\s+/g," ")).filter(Boolean).map(n=>[n.toLocaleLowerCase("id-ID"),n])).values()];}

/** Multi-select restricted to active employees assigned to the current site. */
export function MechanicPicker({value,onChange}:{value:string;onChange:(value:string)=>void}){
 const site=useSiteKode();
 const [employees,setEmployees]=useState<Employee[]>([]);
 const [query,setQuery]=useState("");
 const [open,setOpen]=useState(false);
 const [loading,setLoading]=useState(true);
 const selected=names(value);
 useEffect(()=>{
  let live=true;setLoading(true);
  getEmployees({data:{site}}).then(r=>{if(live)setEmployees(r.employees.filter(e=>e.status==="Aktif"&&e.siteActive));})
   .catch(()=>{if(live)setEmployees([]);}).finally(()=>{if(live)setLoading(false);});
  return()=>{live=false;};
 },[site]);
 const filtered=useMemo(()=>employees.filter(e=>!selected.some(s=>s.toLocaleLowerCase("id-ID")===e.name.toLocaleLowerCase("id-ID"))&&
  (e.name+" "+e.nrp+" "+e.jobTitle).toLocaleLowerCase("id-ID").includes(query.trim().toLocaleLowerCase("id-ID"))).slice(0,20),[employees,selected,query]);
 function toggle(name:string){
  const exists=selected.some(s=>s.toLocaleLowerCase("id-ID")===name.toLocaleLowerCase("id-ID"));
  onChange((exists?selected.filter(s=>s.toLocaleLowerCase("id-ID")!==name.toLocaleLowerCase("id-ID")):[...selected,name]).join(", "));
 }
 return <div className="min-w-0 space-y-2">
  <div className="flex flex-wrap gap-1">{selected.map(n=><span key={n.toLocaleLowerCase("id-ID")} className="inline-flex max-w-full items-center gap-1 rounded-lg border border-line bg-soft px-2 py-1 text-xs font-medium">{n}<button type="button" aria-label={"Hapus "+n} onClick={()=>toggle(n)} className="rounded p-0.5 hover:bg-card"><X className="size-3.5"/></button></span>)}</div>
  <div className="relative">
   <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"/>
   <input value={query} onFocus={()=>setOpen(true)} onChange={e=>{setQuery(e.target.value);setOpen(true);}} onKeyDown={e=>{if(e.key==="Escape")setOpen(false);}}
    placeholder="Cari nama atau NRP karyawan" aria-label="Cari karyawan" className="h-10 w-full rounded-xl border border-line bg-card pl-9 pr-3 text-sm outline-none focus:border-steel focus:ring-2 focus:ring-steel/10"/>
  </div>
  {open?<div className="max-h-48 overflow-y-auto rounded-xl border border-line bg-card p-1">
   {loading?<p className="p-3 text-xs text-muted">Memuat master karyawan…</p>:filtered.length?filtered.map(e=><button key={e.id} type="button" onClick={()=>{toggle(e.name);setQuery("");}}
    className="flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-soft"><span className="min-w-0"><span className="block truncate text-sm font-medium">{e.name}</span><span className="block text-[11px] text-muted">{e.nrp}{e.jobTitle?" · "+e.jobTitle:""}</span></span><Check className="size-4 shrink-0 text-steel"/></button>)
    :<p className="p-3 text-xs text-muted">{employees.length?"Tidak ada karyawan yang cocok.":"Belum ada master karyawan aktif untuk site ini."}</p>}
   <button type="button" onClick={()=>setOpen(false)} className="w-full border-t border-line p-2 text-xs text-muted">Tutup pilihan</button>
  </div>:null}
  <p className="text-xs text-muted">{selected.length} mekanik dipilih · hanya karyawan aktif dari master site ini.</p>
 </div>;
}
