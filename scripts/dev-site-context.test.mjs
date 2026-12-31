import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {refreshSiteNavigation,siteNavigationMatches,siteScopedRouteMatches,siteScopedRouteState} from "../src/lib/site-navigation.ts";
import {normalizeUnitSection,readUnitSection} from "../src/lib/unit-section.ts";
const maco={kode:"maco",nama:"SIS Maco"},testSite={kode:"test",nama:"Test"};
const state=(sites,active=maco,snapshot=active)=>({matches:[{routeId:"/_app",status:"success",loaderData:{app:{signedIn:true,sites,active},snapshot:snapshot?{site:snapshot}:null}}]});
test("site picker waits for newly created site; stale loader is refreshed again without repeating write",async()=>{
 let reads=0,cleared=0;const router={state:state([maco]),clearCache:()=>{cleared++},invalidate:async opts=>{assert.deepEqual(opts,{sync:true,forcePending:true});assert.equal(cleared,reads+1);if(++reads===2)router.state=state([maco,testSite]);}};
 assert.equal(await refreshSiteNavigation(router,{site:testSite,active:true}),true);assert.equal(reads,2);assert.equal(cleared,2);
});
test("site switch disallows mismatched header and master snapshot, then waits for correct site",async()=>{
 let reads=0;const router={state:state([maco,testSite],testSite,maco),clearCache:()=>{},invalidate:async()=>{if(++reads===2)router.state=state([maco,testSite],testSite);}};
 assert.equal(siteNavigationMatches(router,{activeCode:"test"}),false);
 assert.equal(await refreshSiteNavigation(router,{activeCode:"test"}),true);assert.equal(reads,2);
});
test("rename and deactivate ensure picker no longer lists the old active name",()=>{
 const renamed={kode:"test-new",nama:"Test New"};
 const router={state:state([maco,testSite,renamed]),clearCache:()=>{},invalidate:async()=>{}};
 assert.equal(siteNavigationMatches(router,{site:renamed,active:true,previousCode:"test"}),false);
 router.state=state([maco,renamed]);assert.equal(siteNavigationMatches(router,{site:renamed,active:true,previousCode:"test"}),true);
 assert.equal(siteNavigationMatches(router,{site:renamed,active:false}),false);
 router.state=state([maco]);assert.equal(siteNavigationMatches(router,{site:renamed,active:false}),true);
});
test("unresolved or errored navigation never reports success",async()=>{
 let reads=0;const router={state:state([maco]),clearCache:()=>{},invalidate:async()=>{reads++;throw Error("offline");}};
 assert.equal(await refreshSiteNavigation(router,{site:testSite,active:true}),false);assert.equal(reads,2);
});
test("Section takes latest form value, not a previous render",()=>{
 const form=new FormData();form.set("section","TE");form.set("section","TEST");
 assert.deepEqual(readUnitSection(form),{ok:true,value:"TEST"});
 form.set("section","  SUPPORT  HAJU  ");assert.deepEqual(readUnitSection(form),{ok:true,value:"SUPPORT HAJU"});
 assert.equal(normalizeUnitSection("  SUPPORT  HAJU "), "SUPPORT HAJU");
 form.set("section","");assert.deepEqual(readUnitSection(form),{ok:true,value:""});
 form.set("section","A".repeat(121));assert.equal(readUnitSection(form).ok,false);
 assert.equal(readUnitSection(new FormData()).ok,false);
});
test("site master has explicit scope and form uses DOM-native Section value",()=>{
 const master=readFileSync(new URL("../src/routes/_app/master.tsx",import.meta.url),"utf8");
 const settings=readFileSync(new URL("../src/routes/_app/pengaturan.tsx",import.meta.url),"utf8");
 const session=readFileSync(new URL("../src/lib/session-api.ts",import.meta.url),"utf8");
 const app=readFileSync(new URL("../src/routes/_app.tsx",import.meta.url),"utf8");
 assert.match(master,/Master site ini, bukan global/);
 assert.match(master,/const values\s*=\s*new FormData\(event\.currentTarget\);[\s\S]*?const submittedSection\s*=\s*readUnitSection\(values\);/);
 assert.match(master,/section:\s*submittedSection\.value/);
 assert.match(master,/name="section" defaultValue=/);
 assert.match(settings,/Salin master dari \(opsional\)/);
 assert.match(settings,/Salinan awal saja/);
 assert.match(session,/setResponseHeader\("Cache-Control", "private, no-store"\)/);
 assert.match(app,/<Outlet key=\{app.active\?\.kode/);
});

test("never render an old route scope under another site",()=>{
 for(const routeId of ["/_app/backlog","/_app/","/_app/planning-service","/_app/unit/$cn"]){
   const old={routeId,status:"success",loaderData:{siteCode:"maco"}};
   assert.equal(siteScopedRouteMatches([old],"test"),false);
   assert.equal(siteScopedRouteMatches([old],"maco"),true);
   assert.equal(siteScopedRouteMatches([{routeId,status:"pending"}],"test"),false);
   assert.equal(siteScopedRouteMatches([{...old,loaderData:{siteCode:"test"}}],"test"),true);
 }
 assert.equal(siteScopedRouteMatches([{routeId:"/_app/master",status:"success"}],"test"),true);
});
test("a pending child is loading, not a mismatched site; mismatched loaded data is never accepted",()=>{
 const routes=["/_app/","/_app/backlog","/_app/planning-service","/_app/unit/$cn"];
 for(const routeId of routes){
   const pending={routeId,status:"pending"};
   assert.equal(siteScopedRouteState([pending],"maco"),"pending");
   assert.equal(siteScopedRouteMatches([pending],"maco"),false);
   assert.equal(siteScopedRouteState([{...pending,loaderData:{siteCode:"maco"}}],"maco"),"pending");
   assert.equal(siteScopedRouteState([{...pending,loaderData:{siteCode:"test"}}],"maco"),"mismatch");
   assert.equal(siteScopedRouteState([{routeId,status:"success"}],"maco"),"mismatch");
   assert.equal(siteScopedRouteState([{routeId,status:"success",loaderData:{siteCode:"maco"}}],"maco"),"ready");
   assert.equal(siteScopedRouteState([{routeId,status:"success",isFetching:"loader",loaderData:{siteCode:"maco"}}],"maco"),"pending");
 }
 assert.equal(siteScopedRouteState([{routeId:"/_app/master",status:"pending"}],"maco"),"ready");
 const source=readFileSync(new URL("../src/routes/_app.tsx",import.meta.url),"utf8");
 assert.match(source,/const scopeMismatch=!snapshotMatches\|\|childScope==="mismatch"/);
 assert.match(source,/childScope==="pending" \? <RouteSkeleton\/>/);
});

test("a refreshed site label is insufficient while child backlog is stale",()=>{
 const router={state:state([maco,testSite],testSite),clearCache:()=>{},invalidate:async()=>{}};
 router.state.matches.push({routeId:"/_app/backlog",status:"success",loaderData:{siteCode:"maco"}});
 assert.equal(siteNavigationMatches(router,{activeCode:"test"}),false);
 router.state.matches[1].loaderData.siteCode="test";assert.equal(siteNavigationMatches(router,{activeCode:"test"}),true);
});
test("site-bound APIs and route loaders return scope and resist stale cache",()=>{
 const file=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 for(const p of ["backlog-api","operational-kpi-api","ps-planning-api","pica-api","post-service-api"]){
   assert.match(file("src/lib/"+p+".ts"),/setResponseHeader\("Cache-Control","private, no-store"\)/);
   assert.match(file("src/lib/"+p+".ts"),/siteCode:/);
 }
 for(const p of ["backlog","index","planning-service","unit.$cn"]){
   assert.match(file("src/routes/_app/"+p+".tsx"),/staleReloadMode:"blocking"/);
   assert.match(file("src/routes/_app/"+p+".tsx"),/siteCode:/);
 }
 assert.match(file("src/routes/_app.tsx"),/siteScopedRouteState\(state.matches,activeCode\)/);
 assert.match(file("src/lib/backlog-api.ts"),/join part_backlogs b on b.id=h.backlog_id and b.site_id=h.site_id/);
});

test("authenticated API responses cannot use a shared cache; related rows must share site",()=>{
 const file=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 assert.match(file("src/lib/auth/middleware.ts"),/setResponseHeader\("Cache-Control","private, no-store"\)/);
 assert.match(file("src/lib/app-auth.ts"),/setResponseHeader\("Cache-Control","private, no-store"\)/);
 assert.match(file("src/lib/import-run.ts"),/m.event_id=ev.id and m.site_id=ev.site_id/);
 assert.match(file("src/lib/api.ts"),/join events e on e.id=r.event_id and e.site_id=r.site_id/);
 assert.match(file("src/components/shell.tsx"),/unreadState\?\.site===siteCode/);
 assert.match(file("src/routes/_app/chat.tsx"),/messageState\?\.siteCode===siteCode&&messageState.roomId===roomId/);
 assert.match(file("src/routes/_app/karyawan.tsx"),/\[e.siteCode,r.siteCode,p.siteCode\].some\(code=>code!==site\)/);
 assert.match(file("src/lib/api.ts"),/linkedExistingIdentity=true/);
});

test("site switching uses a full-screen loader without the old shell or sticky bars",()=>{
 const file=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const shell=file("src/components/shell.tsx");
 const app=file("src/routes/_app.tsx");
 const loader=file("src/components/app-loading.tsx");
 const css=file("src/styles.css");
 assert.match(shell,/if\(siteSwitching\) return <LoadingScreen label="Memuat site" \/>;/);
 assert.match(app,/if\(scopeMismatch&&!scopeFailed\) return <LoadingScreen label="Memuat site" \/>;/);
 assert.match(loader,/aria-hidden="true" className="loading-edge loading-edge-top"/);
 assert.match(loader,/aria-hidden="true" className="loading-edge loading-edge-bottom"/);
 assert.match(css,/\.app-loading-screen\s*\{\s*position: fixed;\s*inset: 0;/);
 assert.match(css,/\.loading-edge\s*\{\s*position: fixed;[\s\S]*?background-color: var\(--color-bg\)/);
 assert.match(css,/html:has\(\.app-layout\):not\(:has\(\.app-loading-screen\)\) body\s*\{\s*background-color: var\(--color-steel\)/);
});
