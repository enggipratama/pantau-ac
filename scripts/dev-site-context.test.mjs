import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {refreshSiteNavigation,siteNavigationMatches} from "../src/lib/site-navigation.ts";
import {normalizeUnitSection,readUnitSection} from "../src/lib/unit-section.ts";
const maco={kode:"maco",nama:"SIS Maco"},testSite={kode:"test",nama:"Test"};
const state=(sites,active=maco,snapshot=active)=>({matches:[{routeId:"/_app",status:"success",loaderData:{app:{signedIn:true,sites,active},snapshot:snapshot?{site:snapshot}:null}}]});
test("site picker waits for newly created site; stale loader is refreshed again without repeating write",async()=>{
 let reads=0;const router={state:state([maco]),invalidate:async opts=>{assert.deepEqual(opts,{sync:true});if(++reads===2)router.state=state([maco,testSite]);}};
 assert.equal(await refreshSiteNavigation(router,{site:testSite,active:true}),true);assert.equal(reads,2);
});
test("site switch disallows mismatched header and master snapshot, then waits for correct site",async()=>{
 let reads=0;const router={state:state([maco,testSite],testSite,maco),invalidate:async()=>{if(++reads===2)router.state=state([maco,testSite],testSite);}};
 assert.equal(siteNavigationMatches(router,{activeCode:"test"}),false);
 assert.equal(await refreshSiteNavigation(router,{activeCode:"test"}),true);assert.equal(reads,2);
});
test("rename and deactivate ensure picker no longer lists the old active name",()=>{
 const renamed={kode:"test-new",nama:"Test New"};
 const router={state:state([maco,testSite,renamed]),invalidate:async()=>{}};
 assert.equal(siteNavigationMatches(router,{site:renamed,active:true,previousCode:"test"}),false);
 router.state=state([maco,renamed]);assert.equal(siteNavigationMatches(router,{site:renamed,active:true,previousCode:"test"}),true);
 assert.equal(siteNavigationMatches(router,{site:renamed,active:false}),false);
 router.state=state([maco]);assert.equal(siteNavigationMatches(router,{site:renamed,active:false}),true);
});
test("unresolved or errored navigation never reports success",async()=>{
 let reads=0;const router={state:state([maco]),invalidate:async()=>{reads++;throw Error("offline");}};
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
 assert.match(master,/readUnitSection\(new FormData\(event.currentTarget\)\)/);
 assert.match(master,/name="section" defaultValue=/);
 assert.match(settings,/Salin master dari \(opsional\)/);
 assert.match(settings,/Salinan awal saja/);
 assert.match(session,/setResponseHeader\("Cache-Control", "private, no-store"\)/);
 assert.match(app,/<Outlet key=\{app.active\?\.kode/);
});
