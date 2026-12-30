/** Site mutations change the signed-in context as well as its data. Never
 * commit a site switch against a stale parent or a cached site-bound child. */
type SiteIdentity={kode:string;nama:string};
type SiteContext={app?:{signedIn?:boolean;sites?:SiteIdentity[];active?:SiteIdentity|null};snapshot?:{site?:{kode:string}}|null};
type ScopedMatch={routeId?:string;status:string;loaderData?:unknown};
type SiteRouter={
  clearCache():void;
  invalidate(options:{sync:true;forcePending:true}):Promise<unknown>;
  state:{matches:readonly ScopedMatch[]};
};
export type SiteExpectation={activeCode:string}|{site:SiteIdentity;active:boolean;previousCode?:string};

/** Child loaders are cached by route URL, not by site cookie. If a cached
 * response is ever reused, do not display data from the previous site. */
const SITE_SCOPED_ROUTES=new Set(["/_app/","/_app/backlog","/_app/planning-service","/_app/unit/$cn"]);
export function siteScopedRouteMatches(matches:readonly ScopedMatch[],activeCode:string|null):boolean{
  return matches.every(match=>{
    if(!match.routeId||!SITE_SCOPED_ROUTES.has(match.routeId))return true;
    const loaded=match.loaderData as {siteCode?:string|null}|undefined;
    return !!loaded&&loaded.siteCode===activeCode;
  });
}
export function siteNavigationMatches(router:SiteRouter,expected:SiteExpectation):boolean{
  if(router.state.matches.some(m=>m.status==="error"||m.status==="notFound"))return false;
  const loaded=router.state.matches.find(m=>m.routeId==="/_app")?.loaderData as SiteContext|undefined;
  if(!loaded?.app?.signedIn||!loaded.app.sites)return false;
  // The active header, parent snapshot and child route must agree.
  const activeCode=loaded.app.active?.kode??null;
  if(activeCode!==(loaded.snapshot?.site?.kode??null)||!siteScopedRouteMatches(router.state.matches,activeCode))return false;
  if("activeCode" in expected)return activeCode===expected.activeCode&&loaded.app.sites.some(s=>s.kode===expected.activeCode);
  const listed=loaded.app.sites.find(s=>s.kode===expected.site.kode);
  if(expected.previousCode&&expected.previousCode!==expected.site.kode&&loaded.app.sites.some(s=>s.kode===expected.previousCode))return false;
  return expected.active?listed?.nama===expected.site.nama:listed===undefined;
}

/** Invalidation alone leaves stale rows renderable during background reload.
 * Purge route cache/preloads before each read; make the refresh blocking. */
export async function refreshSiteNavigation(router:SiteRouter,expected:SiteExpectation):Promise<boolean>{
  for(let attempt=0;attempt<2;attempt++){
    try{
      router.clearCache();
      await router.invalidate({sync:true,forcePending:true});
      if(siteNavigationMatches(router,expected))return true;
    }catch{/* Retry only the read once, never repeat a committed site write. */}
  }
  return false;
}
