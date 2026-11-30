import { Link, getRouteApi } from "@tanstack/react-router";
import { createContext, useContext } from "react";
import { ShieldAlert, FileQuestion, House, Wrench, RefreshCw } from "lucide-react";
import { BrandLogo } from "@/components/logo-menu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/button";
import { buttonClass } from "@/lib/button-style";
import type { Branding } from "@/lib/session-api";

const rootRoute = getRouteApi("__root__");
export const InsideShell = createContext(false);

function Frame({ code, title, text }: { code: string; title: string; text: string }) {
  const brand = rootRoute.useLoaderData() as Branding | undefined;
  const embedded = useContext(InsideShell);
  const Icon = code === "403" ? ShieldAlert : FileQuestion;
  return (
    <div className={embedded ? "mx-auto flex w-full max-w-md justify-center py-4 sm:py-8" : "flex min-h-dvh w-full items-center justify-center px-4 py-6 sm:px-6"}>
      <div className="w-full min-w-0 max-w-md space-y-4">
        {!embedded && <div className="flex items-center justify-center gap-3"><BrandLogo logo={brand?.logo} name={brand?.name} size="md"/><p className="min-w-0 text-sm font-semibold break-words">{brand?.name}</p></div>}
        <section className="rounded-2xl border border-line bg-card p-5 text-center sm:p-8">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-soft text-steel"><Icon className="h-6 w-6" aria-hidden="true"/></div>
          <Badge tone="neutral">{code}</Badge>
          <h1 className="mt-3 text-xl font-semibold leading-tight sm:text-2xl">{title}</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">{text}</p>
          <Link to="/" className={buttonClass("primary")+" mt-5 min-h-10 w-full justify-center gap-2 sm:w-auto"}><House className="h-4 w-4"/>Kembali ke beranda</Link>
        </section>
        {!embedded && brand?.footer && <p className="text-center text-xs text-muted">{brand.footer}</p>}
      </div>
    </div>
  );
}

export function NotFoundPage() {
  return <Frame code="404" title="Halaman tidak ditemukan" text="Periksa alamat halaman atau kembali ke beranda." />;
}

export function ForbiddenPage() {
  return <Frame code="403" title="Tidak punya akses" text="Akun ini tidak memiliki izin membuka halaman tersebut. Hubungi Superadmin jika memerlukan akses." />;
}

export function MaintenancePage({checking,onRetry}:{checking:boolean;onRetry:()=>void}) {
  const brand = rootRoute.useLoaderData() as Branding | undefined;
  return <div className="flex min-h-dvh w-full items-center justify-center bg-bg px-4 py-6 sm:px-6">
    <div className="w-full min-w-0 max-w-md space-y-4">
      <div className="flex items-center justify-center gap-3"><BrandLogo logo={brand?.logo} name={brand?.name} size="md"/><p className="min-w-0 break-words text-sm font-semibold">{brand?.name}</p></div>
      <section className="rounded-2xl border border-line bg-card p-5 text-center sm:p-8">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-soft text-steel"><Wrench className="h-7 w-7" aria-hidden="true"/></div>
        <Badge tone="warning"><Wrench className="h-3.5 w-3.5" aria-hidden="true"/>Maintenance</Badge>
        <h1 className="mt-3 text-xl font-semibold leading-tight sm:text-2xl">Website sedang maintenance</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">Akses sementara dihentikan selama pemeliharaan sistem. Silakan kembali setelah pemeliharaan selesai.</p>
        <Button variant="primary" className="mt-5 min-h-10 w-full justify-center" loading={checking} onClick={onRetry}><RefreshCw className="h-4 w-4"/>Periksa status</Button>
        <p role="status" className="mt-3 text-xs text-muted">Status diperiksa otomatis setiap 10 detik.</p>
      </section>
      {brand?.footer && <p className="text-center text-xs text-muted">{brand.footer}</p>}
    </div>
  </div>;
}
