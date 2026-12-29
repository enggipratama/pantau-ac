import {useEffect,useRef,useState} from "react";
import {getBearerToken,signOut} from "@/lib/auth/client";
import {Modal} from "@/components/ui";
import {DialogFooter} from "@/components/ui/dialog";
import {btnPrimary,btnSecondary} from "@/lib/button-style";
export function IdleSession(){
 const [remaining,setRemaining]=useState<number|null>(null);
 const [warning,setWarning]=useState(120000);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const deadline=useRef<number|null>(null);
 const warningRef=useRef(120000);
 const pending=useRef(false);
 const lastTouch=useRef(0);
 const alive=useRef(true);
 const expired=useRef(false);
 async function sync(touch=false){
  if(pending.current||expired.current)return;
  pending.current=true;
  try{
   const token=getBearerToken();
   const response=await fetch("/api/auth/idle-status",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json",...(token?{authorization:"Bearer "+token}:{})},body:JSON.stringify({touch})});
   if(!response.ok)throw Error("Session check failed");
   const data=await response.json();
   if(!alive.current)return;
   if(!data.active){expired.current=true;const next="/login?next="+encodeURIComponent(window.location.pathname+window.location.search+window.location.hash);try{await signOut(next);}catch{window.location.replace(next);}return;}
   deadline.current=Date.now()+data.remainingMs;warningRef.current=data.warningMs;
   setWarning(data.warningMs);setRemaining(data.remainingMs);setError("");
  }catch{if(alive.current)setError("Koneksi terputus. Sesi belum dapat diverifikasi.");}
  finally{pending.current=false;}
 }
 useEffect(()=>{
  alive.current=true;
  void sync();
  const activity=(e:Event)=>{if(!e.isTrusted||document.visibilityState!=="visible"||expired.current)return;
   if(deadline.current===null||deadline.current-Date.now()<=warningRef.current)return;
   if(pending.current||Date.now()-lastTouch.current<30000)return;lastTouch.current=Date.now();void sync(true);
  };
  const events=["pointerdown","keydown","wheel","touchstart"];
  for(const e of events)window.addEventListener(e,activity,{passive:true,capture:true});
  const check=()=>{if(document.visibilityState==="visible")void sync();};
  const poll=window.setInterval(check,30000);
  const tick=window.setInterval(()=>{if(deadline.current!==null){const left=Math.max(0,deadline.current-Date.now());setRemaining(left);if(left===0)void sync();}},1000);
  document.addEventListener("visibilitychange",check);window.addEventListener("focus",check);
  return()=>{alive.current=false;for(const e of events)window.removeEventListener(e,activity,true);clearInterval(poll);clearInterval(tick);document.removeEventListener("visibilitychange",check);window.removeEventListener("focus",check);};
 },[]);
 const seconds=Math.ceil((remaining??0)/1000);
 return <Modal open={remaining!==null&&remaining<=warning} title="Sesi hampir berakhir" description={`Sesi berakhir dalam ${Math.floor(seconds/60)} menit ${seconds%60} detik.`} size="sm" onClose={()=>{}} dismissible={false}>
 <div className="space-y-1.5 text-center"><p aria-label="Sisa waktu sesi" className="text-3xl font-bold leading-tight tabular-nums text-steel">{String(Math.floor(seconds/60)).padStart(2,"0")}:{String(seconds%60).padStart(2,"0")}</p>
 <progress className="h-2 w-full accent-steel" aria-label="Sisa waktu sesi" value={Math.min(warning,remaining??0)} max={Math.max(1,warning)}/>
 {error?<p role="alert" className="text-xs text-muted">{error}</p>:null}
 <DialogFooter><button type="button" disabled={busy} onClick={()=>void signOut("/login").catch(()=>setError("Gagal keluar. Coba lagi."))} className={btnSecondary}>Keluar</button><button type="button" disabled={busy||remaining===0} onClick={async()=>{setBusy(true);await sync(true);setBusy(false);}} className={btnPrimary}>Lanjutkan sesi</button></DialogFooter></div>
 </Modal>;
}
