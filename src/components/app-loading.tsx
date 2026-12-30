import { useLayoutEffect } from "react";
import { useRouterState } from "@tanstack/react-router";
import { Skeleton } from "@/components/ui/skeleton";
import { useBranding } from "@/lib/brand-hooks";
import { loadingLetterDelay, setLoadingThemeColor } from "@/lib/loading-brand";
import { PAGE_BG } from "@/lib/site-rules";
import { AppVersion } from "@/components/app-version";

/** Shared wordmark and bar: settings preview is static, screen keeps animation. */
export function LoadingMark({title,subtitle,welcome=false,duration=3000,preview=false}:{title:string;subtitle:string;welcome?:boolean;duration?:number;preview?:boolean}){
  const letters=Array.from(title);
  return <div className={"loading-wordmark flex min-w-0 max-w-full flex-col items-center gap-3 text-center "+(welcome&&!preview?"mektek-welcome":"")} style={welcome&&!preview?{animationDuration:duration+"ms"}:undefined}>
    <span className="loading-wordmark-title max-w-full break-words text-[clamp(1.5rem,4vw,1.75rem)] font-bold leading-tight tracking-[0.14em]">
      {preview?title:letters.map((letter,index)=><span key={index} className="mektek-wordmark-letter" style={{animationDelay:`${loadingLetterDelay(index,letters.length,duration)}ms`}}>{letter===" "?"\u00a0":letter}</span>)}
    </span>
    {subtitle?<span className="max-w-full break-words text-xs font-medium tracking-wide text-muted">{subtitle}</span>:null}
    <div className="h-1 w-24 overflow-hidden rounded-md bg-line"><div style={welcome&&!preview?{animationDuration:duration+"ms"}:undefined} className={"h-full rounded-md bg-steel "+(preview?"w-2/3":welcome?"w-full mektek-welcome-fill":"w-1/2 mektek-loading-bar")}/></div>
  </div>;
}
export function LoadingScreen({ welcome = false, duration = 3000, label = "Memuat aplikasi" }: { welcome?: boolean; duration?: number; label?: string } = {}) {
  const brand=useBranding();
  useLayoutEffect(()=>setLoadingThemeColor(document,PAGE_BG),[]);
  return <div role="status" className="app-loading-screen grid grid-rows-[1fr_auto_1fr] justify-items-center bg-bg px-3 py-3 text-steel">
    <div aria-hidden="true" className="loading-edge loading-edge-top" />
    <div aria-hidden="true" className="loading-edge loading-edge-bottom" />
    <div className="row-start-2 min-w-0 max-w-full px-2" aria-hidden="true"><LoadingMark title={brand?.loadingTitle||brand?.name||"Pantau AC"} subtitle={brand?.loadingSubtitle??brand?.subtitle??"Monitoring komponen AC"} welcome={welcome} duration={duration}/></div>
    <footer className="row-start-3 self-end pb-[env(safe-area-inset-bottom)]"><AppVersion interactive={false} className="text-muted"/></footer>
    <span className="sr-only">{label}</span>
  </div>;
}
export function NavigationProgress() {
  const pending = useRouterState({select:s=>s.status==="pending"});
  return pending ? <div role="progressbar" aria-label="Memuat halaman" className="pointer-events-none absolute inset-x-0 top-0 z-50 h-0.5 overflow-hidden"><div className="mektek-loading-bar h-full w-1/3 bg-steel"/></div> : null;
}
function PanelSkeleton({kind="list"}:{kind?:"list"|"chart"|"form"|"chat"|"part"}) {
  return <div className="min-w-0 space-y-2 rounded-2xl border border-line bg-card p-2.5 sm:p-3">
    <Skeleton className="h-4 w-2/5"/>
    {kind==="chart"?<div className="flex h-40 items-end gap-2">{[45,75,35,90,60,80,50].map((h,i)=><Skeleton key={i} className="flex-1" style={{height:h+"%"}}/>)}</div>:kind==="form"?Array.from({length:5},(_,i)=><div key={i} className="space-y-1.5"><Skeleton className="h-3 w-24"/><Skeleton className="h-9 w-full md:h-8"/></div>):kind==="part"?<div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">{Array.from({length:6},(_,i)=><div key={i} className="space-y-2 rounded-xl border border-line p-2.5"><Skeleton className="h-4 w-4/5"/><Skeleton className="h-3 w-1/2"/><Skeleton className="h-2 w-full"/><Skeleton className="h-14 w-full"/></div>)}</div>:Array.from({length:5},(_,i)=><div key={i} className={kind==="chat"?"flex "+(i%2?"justify-end":"justify-start"):"flex items-center gap-2 border-b border-line pb-3"}>{kind==="chat"?<Skeleton className="h-12 w-2/3"/>:<><div className="flex-1 space-y-2"><Skeleton className="h-3 w-2/5"/><Skeleton className="h-3 w-4/5"/></div><Skeleton className="size-7"/></>}</div>)}
  </div>;
}
export function RouteSkeleton() {
  const path=useRouterState({select:s=>s.location.pathname});
  const form=path.startsWith("/input");
  const settings=path.startsWith("/pengaturan");
  const chat=path.startsWith("/chat");
  const parts=path.startsWith("/monitoring")||path.startsWith("/unit/");
  const charts=path==="/"||path.startsWith("/tren");
  const table=path.startsWith("/hm")||path.startsWith("/master")||path.startsWith("/karyawan");
  return <div role="status" aria-label="Memuat konten halaman" aria-busy="true" className="min-w-0 space-y-2">
    <div className="flex min-w-0 items-center gap-2"><Skeleton className="h-6 w-48 max-w-full"/><span className="shrink-0 text-xs font-medium text-muted">Memuat…</span></div>
    {!chat&&!form&&!settings?<div className="grid grid-cols-2 gap-2 lg:grid-cols-4">{Array.from({length:4},(_,i)=><div key={i} className="flex items-center gap-2 rounded-2xl border border-line bg-card p-2.5"><Skeleton className="size-9 shrink-0"/><div className="flex-1 space-y-2"><Skeleton className="h-3 w-4/5"/><Skeleton className="h-5 w-1/2"/></div></div>)}</div>:null}
    {chat?<div className="min-w-0 space-y-2"><div className="flex items-center gap-2 rounded-2xl border border-line bg-card px-3 py-2"><Skeleton className="size-9 shrink-0"/><div className="flex-1 space-y-2"><Skeleton className="h-4 w-32 max-w-full"/><Skeleton className="h-3 w-24 max-w-full"/></div></div><PanelSkeleton kind="chat"/><div className="flex items-end gap-2 rounded-2xl border border-line bg-card p-2" aria-hidden="true"><Skeleton className="h-9 flex-1 md:h-8"/><Skeleton className="h-9 w-24 shrink-0 md:h-8"/></div></div>
    :settings?<div className="min-w-0 space-y-2"><div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">{Array.from({length:5},(_,i)=><Skeleton key={i} className="h-11 w-full"/>)}</div><PanelSkeleton/></div>
    :form?<div className="grid gap-2 lg:grid-cols-2"><PanelSkeleton kind="form"/><PanelSkeleton kind="form"/></div>
    :parts?<PanelSkeleton kind="part"/>
    :charts?<><div className="grid gap-2 lg:grid-cols-2"><PanelSkeleton kind="chart"/><PanelSkeleton kind="chart"/></div><PanelSkeleton/></>
    :table?<><Skeleton className="h-9 w-full md:h-8"/><PanelSkeleton/></>
    :<><Skeleton className="h-9 w-full md:h-8"/><PanelSkeleton/></>}
  </div>;
}
