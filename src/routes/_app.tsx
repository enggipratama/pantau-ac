import { useEffect, useState, useRef } from "react";
import { MaintenancePage } from "@/components/error-pages";
import { LoadingScreen, RouteSkeleton } from "@/components/app-loading";
import { createFileRoute, Outlet, redirect, useRouter, useRouterState } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { NoAccess } from "@/components/no-access";
import { getSnapshot } from "@/lib/api";
import { getAppContext, getMaintenanceStatus } from "@/lib/session-api";
import {siteScopedRouteState,refreshSiteNavigation} from "@/lib/site-navigation";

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
    if (ctx.maintenance && !ctx.isSuperAdmin) throw redirect({href:"/maintenance"});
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
    const contextApp=Route.useRouteContext().app;
    const router=useRouter();
    const retriedScope=useRef<string|null>(null);
    const [scopeFailed,setScopeFailed]=useState(false);
    const [mode,setMode]=useState(Boolean(app.maintenance));
    useEffect(()=>{setMode(Boolean(app.maintenance));},[app.maintenance]);
    useEffect(()=>{let live=true;let pending=false;const check=async()=>{if(pending)return;pending=true;try{const v=await getMaintenanceStatus();if(!live||!v.signedIn)return;setMode(Boolean(v.maintenance));if(v.maintenance&&!app.isSuperAdmin)window.location.replace("/maintenance");}catch{/* Keep the last known maintenance status; the next poll retries. */}finally{pending=false;}};void check();const timer=window.setInterval(()=>void check(),60000);return()=>{live=false;window.clearInterval(timer);};},[app.isSuperAdmin,app.maintenance]);
    const pathname = useRouterState({ select: (state) => state.location.pathname });
    const activeCode=app.active?.kode??null;
    const childScope=useRouterState({select:state=>siteScopedRouteState(state.matches,activeCode)});
    const contextCode=contextApp.active?.kode??null;
    const snapshotMatches=(snapshot?.site.kode??null)===activeCode&&activeCode===contextCode&&app.user.email===contextApp.user.email;
    const scopeMismatch=!snapshotMatches||childScope==="mismatch";
    const mismatchKey=JSON.stringify([contextCode,activeCode,pathname,contextApp.user.email]);
    useEffect(()=>{
      if(!scopeMismatch){retriedScope.current=null;setScopeFailed(false);return;}
      if(retriedScope.current===mismatchKey)return;
      // Another tab may have changed the site cookie; never keep rendering the
      // former site while the route's fresh authenticated context says otherwise.
      retriedScope.current=mismatchKey;
      if(contextCode)void refreshSiteNavigation(router,{activeCode:contextCode}).then(ok=>{if(!ok&&retriedScope.current===mismatchKey)setScopeFailed(true);});
      else {router.clearCache();void router.invalidate({sync:true,forcePending:true}).catch(()=>{if(retriedScope.current===mismatchKey)setScopeFailed(true);});}
    },[scopeMismatch,mismatchKey,contextCode,router]);
    // Pengaturan and the cross-site view do not need an active site.
    const siteFree = pathname.startsWith("/pengaturan") || pathname.startsWith("/semua-site");
    if((mode||app.maintenance)&&!app.isSuperAdmin) return <MaintenancePage note={app.maintenanceNote} checking={false} onRetry={()=>window.location.replace("/maintenance")}/>;
    if(scopeMismatch&&!scopeFailed) return <LoadingScreen label="Memuat site" />;
    return <Shell app={{...(snapshotMatches?app:contextApp),maintenance:mode}} snapshot={snapshotMatches?snapshot:null}>{scopeMismatch?<div role="alert" className="rounded-xl border border-line bg-card p-3 text-sm">Data site belum bisa dimuat. <button type="button" className="font-semibold text-steel underline" onClick={()=>window.location.reload()}>Muat ulang</button></div>:childScope==="pending" ? <RouteSkeleton/> : snapshot || siteFree ? <Outlet key={app.active?.kode ?? "no-site"}/> : <NoAccess />}</Shell>;
  },
});
