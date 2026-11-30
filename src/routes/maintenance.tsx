import { createFileRoute, redirect } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { getAppContext } from "@/lib/session-api";
import { MaintenancePage } from "@/components/error-pages";

export const Route = createFileRoute("/maintenance")({
  beforeLoad: async () => {
    const app = await getAppContext();
    if (!app.signedIn) throw redirect({to:"/login"});
    if (!app.maintenance || app.isSuperAdmin) throw redirect({to:"/"});
    return {note:app.maintenanceNote??""};
  },
  component: Maintenance,
});

function Maintenance() {
  const context=Route.useRouteContext();
  const [note,setNote]=useState(context.note);
  const [checking,setChecking]=useState(false);
  const pending=useRef(false);
  async function check() {
    if(pending.current)return;
    pending.current=true;setChecking(true);
    try {
      const app=await getAppContext();
      if(!app.signedIn)window.location.replace("/login");
      else if(!app.maintenance||app.isSuperAdmin)window.location.replace("/");
      else setNote(app.maintenanceNote??"");
    } catch { /* Keep maintenance screen if connection fails. */ }
    finally {pending.current=false;setChecking(false);}
  }
  useEffect(()=>{const timer=window.setInterval(()=>void check(),10000);return()=>window.clearInterval(timer);},[]);
  return <MaintenancePage note={note} checking={checking} onRetry={()=>void check()}/>;
}
