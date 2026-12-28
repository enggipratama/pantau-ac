import { Link } from "@tanstack/react-router";
import { CheckCircle2, Circle, ChevronDown, ChevronRight, ClipboardCheck } from "lucide-react";
import type { SetupStep, SetupStepId } from "@/lib/site-onboarding";
import { buttonClass } from "@/lib/button-style";

function StepLink({id,children,className}:{id:SetupStepId;children:React.ReactNode;className?:string}) {
  if(id==="kategori"||id==="komponen"||id==="problem"||id==="unit")return <Link to="/master" search={{tab:id}} className={className}>{children}</Link>;
  if(id==="karyawan")return <Link to="/karyawan" className={className}>{children}</Link>;
  if(id==="hm")return <Link to="/input" search={{jenis:"UPDATE HM"}} className={className}>{children}</Link>;
  return <Link to="/input" search={{jenis:"GANTI KOMPONEN"}} className={className}>{children}</Link>;
}

export function SiteSetupChecklist({steps}:{steps:SetupStep[]}) {
  const done=steps.filter(s=>s.done).length;
  const next=steps.find(s=>!s.done);
  if(!next)return null;
  return <section aria-label="Checklist mulai site" className="min-w-0 rounded-2xl border border-line bg-card p-2.5 sm:p-3">
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
      <div className="min-w-0 flex-1">
        <h2 className="flex min-w-0 items-center gap-1.5 text-sm font-semibold"><ClipboardCheck className="size-4 shrink-0 text-steel" aria-hidden="true"/>Mulai dari nol</h2>
        <p className="mt-0.5 text-xs text-muted" aria-live="polite">{done}/{steps.length} tahap · Berikutnya: {next.label}</p>
      </div>
      <StepLink id={next.id} className={buttonClass("secondary")+" shrink-0 gap-1.5"}>Mulai <ChevronRight className="size-4" aria-hidden="true"/></StepLink>
    </div>
    <details className="mt-1.5 min-w-0">
      <summary className="flex min-h-8 cursor-pointer items-center justify-between rounded-lg px-1 text-xs font-semibold text-steel hover:bg-soft">Lihat checklist <ChevronDown className="size-4" aria-hidden="true"/></summary>
      <ol className="grid min-w-0 gap-1.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {steps.map(step=><li key={step.id} className="min-w-0 rounded-xl border border-line bg-soft/40">
          <StepLink id={step.id} className="flex h-full min-w-0 items-start gap-2 rounded-xl p-2 hover:bg-soft focus-visible:outline-2 focus-visible:outline-steel" >
            {step.done?<CheckCircle2 className="mt-0.5 size-4 shrink-0 text-ok" aria-label="Selesai"/>:<Circle className="mt-0.5 size-4 shrink-0 text-muted" aria-label="Belum selesai"/>}
            <span className="min-w-0"><span className="block text-[13px] font-semibold leading-snug">{step.label}</span><span className="block break-words text-xs leading-snug text-muted">{step.note}</span></span>
          </StepLink>
        </li>)}
      </ol>
      <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-line pt-2">
        <span className="text-xs font-semibold text-muted">Setelah siap:</span>
        <Link to="/monitoring" className={buttonClass("secondary",{size:"sm"})}>Daftar part</Link>
        <Link to="/kebutuhan-part" className={buttonClass("secondary",{size:"sm"})}>Kebutuhan Part</Link>
        <Link to="/planning-service" search={{unit:undefined,catat:undefined}} className={buttonClass("secondary",{size:"sm"})}>Planning PS</Link>
        <Link to="/backlog" search={{unit:undefined,part:undefined,section:undefined,create:undefined}} className={buttonClass("secondary",{size:"sm"})}>Backlog</Link>
        <Link to="/panduan" className={buttonClass("secondary",{size:"sm"})}>Panduan</Link>
      </div>
    </details>
  </section>;
}
