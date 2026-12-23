import { Link, getRouteApi } from "@tanstack/react-router";
import { useContext, useState, useRef, useEffect, type ReactNode } from "react";
import { ShieldAlert, FileQuestion, ArrowLeft, Wrench, RefreshCw, Clock, LogOut, CalendarDays, MessageSquare } from "lucide-react";
import { BrandLogo } from "@/components/logo-menu";
import { AppVersion } from "@/components/app-version";
import { Badge } from "@/components/ui/badge";
import { signOut } from "@/lib/auth/client";
import { Button } from "@/components/button";
import { buttonClass } from "@/lib/button-style";
import type { Branding } from "@/lib/session-api";
import { InsideShell } from "@/lib/inside-shell";

const rootRoute = getRouteApi("__root__");


function StatusLayout({kind,title,description,children,footer,details}:{kind:"403"|"404"|"maintenance";title:string;description:string;children:ReactNode;footer?:ReactNode;details?:ReactNode}) {
  const brand = rootRoute.useLoaderData() as Branding | undefined;
  const embedded = useContext(InsideShell);
  const maintenance=kind==="maintenance";
  const Icon=maintenance?Wrench:kind==="403"?ShieldAlert:FileQuestion;
  return (
    <div className={embedded?"app-status-embedded mx-auto flex w-full min-w-0 flex-1 items-center justify-center px-2 py-4 sm:px-4 sm:py-6":"flex min-h-dvh w-full items-center justify-center bg-bg px-3 py-4 sm:px-6 sm:py-6"}>
      <section className="w-full min-w-0 max-w-md overflow-hidden rounded-2xl border border-line bg-card">
        {!embedded&&<div className="flex items-center gap-2 border-b border-line px-4 py-3">
          <BrandLogo logo={brand?.logo} name={brand?.name} size="sm" className="!h-9 !max-w-10 shrink-0"/>
          <div className="min-w-0"><p className="line-clamp-2 text-[13px] font-semibold leading-tight break-words">{brand?.name}</p><p className="mt-0.5 text-[11px] leading-tight text-muted">{brand?.subtitle}</p></div>
        </div>}
        <div className="min-w-0 p-2.5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-soft text-steel"><Icon className="h-6 w-6" strokeWidth={1.8} aria-hidden="true"/></div>
            <Badge tone={maintenance?"warning":"neutral"} className="shrink-0">{maintenance?"Pemeliharaan":`Kode ${kind}`}</Badge>
          </div>
          <h1 className="text-[22px] font-bold leading-tight tracking-tight text-ink sm:text-[26px]">{title}</h1>
          <p className="mt-1.5 max-w-full text-[13px] leading-relaxed text-muted">{description}</p>
          {details}
          <div className="mt-2 grid w-full grid-cols-2 items-stretch gap-2 [&>*]:min-w-0 [&>*:only-child]:col-span-2 lg:flex lg:justify-end lg:[&_button]:w-32 lg:[&_button]:max-w-32 lg:[&_a]:w-32 lg:[&_a]:max-w-32 lg:[&>*]:flex-none [&_a]:w-full [&_a]:justify-center [&_button]:w-full [&_button]:justify-center">{children}</div>
        </div>
        {(footer || !embedded) && <footer className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 border-t border-line bg-soft/50 px-4 py-3 text-xs leading-relaxed text-muted">{footer && <div className="flex min-w-0 flex-1 items-center gap-2">{footer}</div>}{!embedded && <AppVersion className="ml-auto text-muted" />}</footer>}
      </section>
    </div>
  );
}

function Frame({code,title,text}:{code:"403"|"404";title:string;text:string}) {
  return <StatusLayout kind={code} title={title} description={text}>
    <Link to="/" className={buttonClass("primary", { className: "min-h-9 md:min-h-8 min-w-0 w-full justify-center gap-1.5 shadow-none hover:shadow-none sm:min-h-9" })}><ArrowLeft className="h-4 w-4"/>Beranda</Link>
  </StatusLayout>;
}

export function NotFoundPage() {
  return <Frame code="404" title="Halaman tidak ditemukan" text="Alamat halaman mungkin berubah atau tidak tersedia. Kembali ke beranda untuk melanjutkan." />;
}

export function ForbiddenPage() {
  return <Frame code="403" title="Akses dibatasi" text="Akun Anda tidak memiliki izin untuk membuka halaman ini. Hubungi super admin jika memerlukan akses." />;
}

export function MaintenancePage({checking,onRetry,note=""}:{checking:boolean;onRetry:()=>void;note?:string}) {
  const [now,setNow]=useState<Date|null>(null);
  useEffect(()=>{setNow(new Date());const timer=window.setInterval(()=>setNow(new Date()),1000);return()=>window.clearInterval(timer);},[]);
  const time=now?new Intl.DateTimeFormat("id-ID",{timeZone:"Asia/Makassar",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).format(now).replaceAll(".",":"):null;
  const day=now?new Intl.DateTimeFormat("id-ID",{timeZone:"Asia/Makassar",weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(now):null;
  const [leaving,setLeaving]=useState(false);
  const [error,setError]=useState("");
  const pending=useRef(false);
  async function logout(){
    if(pending.current)return;
    pending.current=true;setLeaving(true);setError("");
    try{await signOut("/login");}
    catch{setError("Gagal keluar. Silakan coba lagi.");pending.current=false;setLeaving(false);}
  }
  return <StatusLayout kind="maintenance" title="Sistem dalam pemeliharaan" description="Kami sedang melakukan pemeliharaan sistem. Akses akan kembali tersedia setelah proses selesai." details={<div className="mt-2 space-y-2"><div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-soft/50 p-2.5"><div><p className="text-xs text-muted">Waktu sekarang</p><p className="flex min-h-7 items-center gap-1.5 text-xl font-semibold tabular-nums" role={now?undefined:"status"} aria-label={now?undefined:"Memuat jam"}>{time?<>{time} <span className="text-xs font-medium text-muted">WITA</span></>:<span className="h-5 w-32 animate-pulse rounded bg-line/70 motion-reduce:animate-none" aria-hidden="true"/>}</p></div><span className="flex min-h-4 min-w-0 items-center gap-1 text-xs text-muted"><CalendarDays className="h-4 w-4 shrink-0"/>{day??<span className="h-3 w-36 animate-pulse rounded bg-line/70 motion-reduce:animate-none" aria-hidden="true"/>}</span></div>{note.trim()&&<div className="rounded-xl border border-line p-2.5"><p className="flex items-center gap-2 text-xs font-semibold"><MessageSquare className="h-4 w-4"/>Catatan pemeliharaan super admin</p><p className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere] text-[13px] text-muted">{note}</p></div>}</div>} footer={<><Clock className="h-4 w-4 shrink-0" aria-hidden="true"/><span role="status">Pemeriksaan status otomatis setiap 10 detik.</span></>}>
    <Button variant="primary" className="min-h-9 min-w-0 w-full justify-center md:min-h-8" loading={checking} loadingText="Memeriksa…" disabled={leaving} onClick={onRetry}><RefreshCw className="h-4 w-4"/>Periksa</Button>
    <Button variant="secondary" className="min-h-9 min-w-0 w-full justify-center md:min-h-8" loading={leaving} loadingText="Keluar…" disabled={checking} onClick={()=>void logout()}><LogOut className="h-4 w-4"/>Keluar</Button>
    {error&&<p role="alert" className="col-span-full w-full text-xs font-medium text-danger">{error}</p>}
  </StatusLayout>;
}
