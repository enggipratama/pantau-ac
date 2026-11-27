import { Button } from "@/components/button";
import { Badge } from "@/components/ui/badge";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { useSnapshot } from "@/lib/role";
import { X, Plus } from "lucide-react";

function names(raw:string){return [...new Map(raw.split(",").map(n=>n.trim().replace(/\s+/g," ")).filter(Boolean).map(n=>[n.toLowerCase(),n])).values()];}
export function MechanicPicker({value,onChange}:{value:string;onChange:(value:string)=>void}){
 const {events}=useSnapshot();
 const [query,setQuery]=useState("");
 const [open,setOpen]=useState(false);
 const [error,setError]=useState("");
 const selected=names(value);
 const suggestions=names(events.filter(e=>e.jenis==="GANTI KOMPONEN").map(e=>e.mechanicName??"").join(",")).filter(n=>!selected.some(s=>s.toLowerCase()===n.toLowerCase())&&n.toLowerCase().includes(query.trim().toLowerCase())).sort((a,b)=>a.localeCompare(b)).slice(0,12);
 function add(raw:string){
   const next=names([...selected,raw].join(", ")).join(", ");
   if(next.length>120){setError("Total nama maksimal 120 karakter.");return;}
   onChange(next);setQuery("");setError("");setOpen(false);
 }
 return <div className="min-w-0 space-y-2">
  <div className="flex flex-wrap gap-1">{selected.map(n=><span key={n.toLowerCase()} className="inline-flex max-w-full items-center gap-1"><Badge tone="neutral"><span className="break-words">{n}</span><button type="button" className="flex size-6 shrink-0 items-center justify-center rounded-md hover:bg-soft" aria-label={"Hapus "+n} onClick={()=>{onChange(selected.filter(s=>s!==n).join(", "));setError("");}}><X className="size-3.5"/></button></Badge></span>)}</div>
  <div className="flex min-w-0 items-center gap-2"><Input className="min-w-0 flex-1" value={query} maxLength={120} placeholder="Cari atau tambah mekanik" aria-label="Cari atau tambah mekanik" onFocus={()=>setOpen(true)} onChange={e=>{setQuery(e.target.value);setOpen(true);}} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();if(query.trim())add(query);}if(e.key==="Escape")setOpen(false);}}/><Button type="button" variant="secondary" className="shrink-0" aria-label="Tambah mekanik" disabled={!query.trim()} onClick={()=>add(query)}><Plus className="size-4"/></Button></div>
  {open?<div className="max-h-40 min-w-0 overflow-y-auto overflow-x-hidden rounded-xl border border-line bg-card p-1">{suggestions.map(n=><button type="button" key={n.toLowerCase()} className="block min-h-9 w-full break-words rounded-lg px-2 py-2 text-left text-sm hover:bg-soft" onClick={()=>add(n)}>{n}</button>)}{!suggestions.length?<p className="p-2 text-xs text-muted">Tidak ada nama cocok. Tambahkan nama baru dengan tombol +.</p>:null}<button type="button" className="w-full p-1 text-xs text-muted" onClick={()=>setOpen(false)}>Tutup pilihan</button></div>:null}
  <p className="text-xs text-muted">{selected.length} mekanik dipilih</p>{error?<p role="alert" className="text-xs text-danger">{error}</p>:null}
 </div>;
}
