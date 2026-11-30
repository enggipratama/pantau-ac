import { useEffect, useState } from "react";
import { Wrench } from "lucide-react";
import { LoadingScreen } from "@/components/app-loading";
import { createFileRoute, Outlet, redirect, useRouterState } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { NoAccess } from "@/components/no-access";
import { getSnapshot } from "@/lib/api";
import { getAppContext } from "@/lib/session-api";

/**
 * Every app page needs a signed-in, active account with access to at least one
 * site. The active site comes from the server (cookie preference, validated
 * against the account's access); every server call re-checks it.
 */
export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ location }) => {
    const ctx = await getAppContext();
    if (!ctx.signedIn) {
      throw redirect({ to: "/login", search: { next: location.href, ...(ctx.reason === "inactive" ? { inactive: 1 as const } : {}) } });
    }
    if (!ctx.maintenance && ctx.mustChangePassword) throw redirect({ to: "/ganti-password" });
    return { app: ctx };
  },
  loader: async ({ context }) => {
    const app = context.app;
    if (!app.active) return { app, snapshot: null };
    return { app, snapshot: await getSnapshot({ data: { site: app.active.kode } }) };
  },
  pendingComponent: LoadingScreen,
  component: function AppLayout() {
    const { app, snapshot } = Route.useLoaderData();
    const [blocked,setBlocked]=useState(Boolean(app.maintenance&&!app.isSuperAdmin));
    useEffect(()=>{if(app.isSuperAdmin)return;let live=true;const check=()=>{void getAppContext().then(v=>{if(!live)return;if(v.signedIn&&v.maintenance&&!v.isSuperAdmin)setBlocked(true);else if(blocked)window.location.reload();}).catch(()=>{});};check();const timer=window.setInterval(check,10000);return()=>{live=false;window.clearInterval(timer);};},[app.isSuperAdmin,blocked]);
    const pathname = useRouterState({ select: (state) => state.location.pathname });
    // Pengaturan and the cross-site view do not need an active site.
    const siteFree = pathname.startsWith("/pengaturan") || pathname.startsWith("/semua-site");
    if(blocked || (app.maintenance&&!app.isSuperAdmin)) return <div className="grid min-h-dvh place-items-center bg-soft p-4"><div className="w-full max-w-sm rounded-2xl border border-line bg-card p-6 text-center"><Wrench className="mx-auto mb-4 h-10 w-10 text-steel"/><h1 className="text-lg font-bold">Website sedang maintenance</h1><p className="mt-2 text-sm text-muted">Akses dan input data sementara dihentikan. Halaman akan diperiksa otomatis setiap 10 detik.</p><button className="mt-4 rounded-lg border border-line px-4 py-2 text-sm font-semibold" onClick={()=>window.location.reload()}>Coba lagi</button></div></div>;
    return <Shell app={app} snapshot={snapshot}>{snapshot || siteFree ? <Outlet /> : <NoAccess />}</Shell>;
  },
});
