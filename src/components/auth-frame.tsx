import { Fan } from "lucide-react";
import { Card } from "@/components/ui/card";
import type { ReactNode } from "react";
import { BrandLogo } from "@/components/logo-menu";
import { AppVersion } from "@/components/app-version";
import { useBranding } from "@/lib/brand-hooks";


/** Login / reset / change-password frame, branded from Pengaturan → Website. */
export function AuthFrame({ subtitle, children }: { subtitle: string; children: ReactNode }) {
  const brand = useBranding();
  return (
    <main className="ac-auth grid min-h-dvh place-items-center bg-bg px-4 py-6 sm:py-8">
      <div className="auth-frame">
        <div className="auth-brand">
          <Fan aria-hidden="true" strokeWidth={0.55} className="auth-fan"/><BrandLogo logo={brand.logo} name={brand.name} size="lg" className="!h-16 sm:!h-20 !max-w-[14rem] !rounded-xl" />
          <div className="min-w-0">
            <h1 className="text-[22px] font-bold sm:text-[26px] text-steel leading-tight text-pretty [overflow-wrap:anywhere]">{brand.name}</h1>
            {brand.subtitle && brand.subtitle !== brand.name ? <p className="mt-1 text-xs text-muted">{brand.subtitle}</p> : null}
            <p className="mt-1 text-xs text-muted">{subtitle}</p>
          </div>
        </div>
        <div className="auth-form"><Card className="rounded-2xl p-5 shadow-none sm:p-6">{children}</Card>
        <footer className="mt-2 flex flex-wrap items-baseline justify-center gap-x-2 gap-y-1 text-center text-xs text-muted">{brand.footer ? <span className="min-w-0 break-words text-pretty">{brand.footer}</span> : null}<AppVersion className="text-muted" /></footer></div>
      </div>
    </main>
  );
}
