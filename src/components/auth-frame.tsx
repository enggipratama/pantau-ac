import type { ReactNode } from "react";
import { LogoMark } from "@/components/logo-menu";
import { useBranding } from "@/lib/brand-hooks";


/** Login / reset / change-password frame, branded from Pengaturan → Website. */
export function AuthFrame({ subtitle, children }: { subtitle: string; children: ReactNode }) {
  const brand = useBranding();
  return (
    <main className="grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-5 flex items-center gap-3">
          <span className="rounded-lg bg-steel p-1.5">
            <LogoMark logo={brand.logo} />
          </span>
          <div>
            <h1 className="text-xl font-semibold">{brand.name}</h1>
            <p className="text-sm text-muted">{subtitle}</p>
          </div>
        </div>
        <section className="rounded-xl border border-line bg-card p-5">{children}</section>
        {brand.footer ? <p className="mt-4 text-center text-xs text-pretty text-muted">{brand.footer}</p> : null}
      </div>
    </main>
  );
}
