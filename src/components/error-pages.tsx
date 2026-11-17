import { Link, getRouteApi } from "@tanstack/react-router";
import { BrandLogo } from "@/components/logo-menu";
import type { Branding } from "@/lib/session-api";

const rootRoute = getRouteApi("__root__");

function Frame({ code, title, text }: { code: string; title: string; text: string }) {
  const brand = rootRoute.useLoaderData() as Branding | undefined;
  return (
    <main className="grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-sm space-y-4">
        <div className="flex items-center gap-3">
          <BrandLogo logo={brand?.logo} name={brand?.name} size="md" />
          <p className="min-w-0 text-base font-semibold leading-tight [overflow-wrap:anywhere]">{brand?.name}</p>
        </div>
        <section className="rounded-xl border border-line bg-card p-5">
          <p className="font-mono text-sm text-muted">{code}</p>
          <h1 className="mt-1 text-xl font-semibold">{title}</h1>
          <p className="mt-2 text-sm text-pretty text-muted">{text}</p>
          <Link to="/" className="mt-4 inline-flex min-h-11 items-center font-medium text-steel underline underline-offset-4">
            Kembali ke beranda
          </Link>
        </section>
        {brand?.footer ? <p className="text-center text-xs text-muted">{brand.footer}</p> : null}
      </div>
    </main>
  );
}

export function NotFoundPage() {
  return <Frame code="404" title="Halaman tidak ada" text="Alamat ini tidak ditemukan. Periksa tautannya atau kembali ke beranda." />;
}

export function ForbiddenPage() {
  return <Frame code="403" title="Tidak punya akses" text="Akun ini tidak punya hak membuka halaman ini. Minta super admin bila perlu akses." />;
}
