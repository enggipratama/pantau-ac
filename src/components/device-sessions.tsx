import { useEffect,useState } from "react";
import { Smartphone, Monitor, LogOut, ShieldCheck } from "lucide-react";
import { Button } from "@/components/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { listOwnDevices,revokeOwnDevice,getDeviceLimits,saveDeviceLimits } from "@/lib/device-sessions-api";
import { showToast,showErrorToast } from "@/lib/toast";

export function DeviceSessions(){
 const [rows,setRows]=useState<Awaited<ReturnType<typeof listOwnDevices>>>([]);
 const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState("");
 const [confirm,setConfirm]=useState<string|null>(null);
 async function load(){try{setRows(await listOwnDevices());setError("");}catch{setError("Sesi tidak dapat dimuat.");}finally{setLoading(false);}}
 useEffect(()=>{void load();},[]);
 async function revoke(){setBusy(true);try{await revokeOwnDevice({data:confirm==="all"?{}:{id:confirm!}});showToast("Sesi perangkat dikeluarkan.");setConfirm(null);await load();}catch{showErrorToast("Gagal mengeluarkan sesi.");}finally{setBusy(false);}}
 return <div className="min-w-0 space-y-2.5"><p className="text-xs leading-relaxed text-muted">Kelola sesi login akun ini. Satu perangkat dapat memiliki beberapa sesi browser.</p>
 {loading?<p role="status" className="text-[13px] text-muted">Memuat sesi…</p>:error?<p role="alert" className="text-[13px] font-medium text-danger">{error}</p>:<><p className="text-[13px] font-semibold text-ink">{rows.length} sesi aktif</p>{rows.map(r=>{const a=r.agent??"";const mobile=/Android|iPhone|iPad|Mobile/i.test(a);const Icon=mobile?Smartphone:Monitor;const os=/iPhone/i.test(a)?"iPhone":/iPad/i.test(a)?"iPad":/Android/i.test(a)?"Android":/Windows/i.test(a)?"Windows":/Macintosh/i.test(a)?"macOS":"Perangkat lain";const browser=/Edg/i.test(a)?"Edge":/Chrome|CriOS/i.test(a)?"Chrome":/Firefox|FxiOS/i.test(a)?"Firefox":/Safari/i.test(a)?"Safari":"Browser lain";return <div key={r.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-card p-2.5"><Icon className="h-5 w-5 shrink-0 text-steel"/><div className="min-w-0 flex-1"><p className="truncate text-[13px] font-semibold" title={`${os} · ${browser}`}>{os} · {browser}</p><p className="truncate text-xs text-muted">Aktivitas: {new Date(r.last).toLocaleString("id-ID",{timeZone:"Asia/Makassar"})} WITA</p></div>{r.current?<Badge tone="ok"><ShieldCheck className="h-3.5 w-3.5"/>Sesi ini</Badge>:<Button variant="secondary" size="sm" disabled={busy} onClick={()=>setConfirm(r.id)}><LogOut className="h-4 w-4"/>Keluarkan</Button>}</div>})}<Button variant="secondary" className="w-full" disabled={busy||!rows.some(r=>!r.current)} onClick={()=>setConfirm("all")}>Keluarkan sesi lain</Button></>}
 <ConfirmDialog open={confirm!==null} title="Keluarkan sesi?" description="Perangkat yang dipilih harus login kembali. Sesi ini tetap aktif." confirmLabel="Keluarkan" tone="danger" busy={busy} onConfirm={()=>void revoke()} onOpenChange={v=>{if(!v&&!busy)setConfirm(null);}}/>
 </div>;
}
export function DeviceLimits(){
 const [limits,setLimits]=useState<Awaited<ReturnType<typeof getDeviceLimits>>|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 useEffect(()=>{getDeviceLimits().then(setLimits).catch(()=>setError("Batas sesi tidak dapat dimuat."));},[]);
 async function save(){if(!limits)return;setBusy(true);try{await saveDeviceLimits({data:limits});showToast("Batas sesi disimpan.");}catch{showErrorToast("Batas sesi gagal disimpan.");}finally{setBusy(false);}}
 return <section className="min-w-0 space-y-2.5 rounded-2xl border border-line bg-card p-3 sm:p-4"><h2 className="text-[15px] font-semibold text-ink">Batas sesi login</h2><p className="text-xs leading-relaxed text-muted">Login baru ditolak jika batas tercapai. Sesi lama tidak otomatis dikeluarkan.</p>{error&&<p role="alert" className="text-[13px] font-medium text-danger">{error}</p>}{limits&&<form onSubmit={e=>{e.preventDefault();void save();}} className="space-y-3"><div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-3">{(["superadmin","admin","viewer_all","viewer"] as const).map((k,i)=><label key={k} className="block space-y-1.5 text-[13px] font-medium text-ink">{["Super admin","Admin site","Lihat semua site","Lihat saja"][i]}<Input type="number" min={1} max={20} required value={limits[k]} onChange={e=>setLimits({...limits,[k]:Number(e.target.value)})}/></label>)}</div><Button type="submit" variant="primary" loading={busy}>Simpan batas</Button></form>}</section>;
}
