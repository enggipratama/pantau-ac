/** Site mutations change the signed-in context as well as its data. The picker
 * must never report success against a stale parent loader or mismatched snapshot. */
type SiteIdentity={kode:string;nama:string};
type SiteContext={app?:{signedIn?:boolean;sites?:SiteIdentity[];active?:SiteIdentity|null};snapshot?:{site?:{kode:string}}|null};
type SiteRouter={
  invalidate(options:{sync:true}):Promise<unknown>;
  state:{matches:readonly {routeId?:string;status:string;loaderData?:unknown}[]};
};
export type SiteExpectation={activeCode:string}|{site:SiteIdentity;active:boolean;previousCode?:string};

export function siteNavigationMatches(router:SiteRouter,expected:SiteExpectation):boolean{
  if(router.state.matches.some(m=>m.status==="error"||m.status==="notFound"))return false;
  const loaded=router.state.matches.find(m=>m.routeId==="/_app")?.loaderData as SiteContext|undefined;
  if(!loaded?.app?.signedIn||!loaded.app.sites)return false;
  // The site label and data must come from the same server-resolved active site.
  if((loaded.app.active?.kode??null)!==(loaded.snapshot?.site?.kode??null))return false;
  if("activeCode" in expected)return loaded.app.active?.kode===expected.activeCode
    &&loaded.app.sites.some(s=>s.kode===expected.activeCode);
  const listed=loaded.app.sites.find(s=>s.kode===expected.site.kode);
  if(expected.previousCode&&expected.previousCode!==expected.site.kode&&loaded.app.sites.some(s=>s.kode===expected.previousCode))return false;
  return expected.active?listed?.nama===expected.site.nama:listed===undefined;
}

/** Retry only the read/invalidation, not the successful write. A caller can
 * perform an automatic navigation reload as the last resort. */
export async function refreshSiteNavigation(router:SiteRouter,expected:SiteExpectation):Promise<boolean>{
  for(let attempt=0;attempt<2;attempt++){
    try{await router.invalidate({sync:true});if(siteNavigationMatches(router,expected))return true;}catch{/* Retry the read once. */}
  }
  return false;
}
