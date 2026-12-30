import { appBuild } from "@/lib/app-version";
import { Card } from "@/components/ui/card";
import type { ReactNode } from "react";
import { BrandLogo } from "@/components/logo-menu";
import { AppVersion } from "@/components/app-version";
import { useBranding } from "@/lib/brand-hooks";


/** Login / reset / change-password frame, branded from Pengaturan → Website. */
export function AuthFrame({ subtitle, children }: { subtitle: string; children: ReactNode }) {
  const brand = useBranding();
  return (
    <main className="grid min-h-dvh place-items-center bg-bg px-4 py-6 sm:py-8">
      <div className="w-full max-w-sm">
        {appBuild.environment!=="production"&&<p role="status" className="mb-3 rounded-md bg-amber-bg px-2 py-1 text-center text-xs font-semibold text-amber">{appBuild.environment==="development"?"DEV":appBuild.environment==="preview"?"PREVIEW":"LOKAL"} · Lingkungan uji, bukan produksi</p>}
        <div className="mb-5 flex flex-col items-center gap-2 text-center">
          <BrandLogo logo={brand.logo} name={brand.name} size="lg" className="!h-16 sm:!h-20 !max-w-[14rem] !rounded-xl" />
          <div className="min-w-0">
            <h1 className="text-[22px] font-bold sm:text-[26px] text-steel leading-tight text-pretty [overflow-wrap:anywhere]">{brand.name}</h1>
            {brand.subtitle && brand.subtitle !== brand.name ? <p className="mt-1 text-xs text-muted">{brand.subtitle}</p> : null}
            <p className="mt-1 text-xs text-muted">{subtitle}</p>
          </div>
        </div>
        <Card className="rounded-2xl p-2.5 shadow-none sm:p-3">{children}</Card>
        <footer className="mt-2 flex flex-wrap items-baseline justify-center gap-x-2 gap-y-1 text-center text-xs text-muted">{brand.footer ? <span className="min-w-0 break-words text-pretty">{brand.footer}</span> : null}<AppVersion className="text-muted" /></footer>
      </div>
    </main>
  );
}
