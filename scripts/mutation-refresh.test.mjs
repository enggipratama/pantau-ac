import test from "node:test";
import assert from "node:assert/strict";
import { refreshSiteData } from "../src/lib/mutation-refresh.ts";
test("mutation refresh waits for actual router sync and local data",async()=>{
 let options,releaseRouter,releaseLocal,settled=false;
 const router={invalidate(opts){options=opts;return new Promise(r=>releaseRouter=r);},state:{matches:[{status:"success"}]}};
 const sync=refreshSiteData(router,()=>new Promise(r=>releaseLocal=r)).then(v=>{settled=true;return v;});
 assert.deepEqual(options,{sync:true});releaseRouter();await Promise.resolve();assert.equal(settled,false);releaseLocal(true);assert.equal(await sync,true);
});
test("committed mutations with failed refresh are distinct from a failed write",async()=>{
 assert.equal(await refreshSiteData({invalidate:async()=>{throw Error("timeout")}}),false);
 assert.equal(await refreshSiteData({invalidate:async()=>{},state:{matches:[{status:"error"}]}}),false);
 assert.equal(await refreshSiteData({invalidate:async()=>{}},async()=>false),false);
 assert.equal(await refreshSiteData({invalidate:async()=>{}},async()=>{}),true);
});
