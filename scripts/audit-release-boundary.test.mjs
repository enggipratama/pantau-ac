import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {isProductionDeployment,productionStandbyUrl} from "../src/lib/deployment-boundary.ts";
import {wholePercentages} from "../src/lib/status-percent.ts";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("production credentials never selected by preview or local",()=>{
  for(const VERCEL_ENV of ["preview","development",undefined]) {
    const env={VERCEL_ENV,TEMPDB2_DATABASE_URL:"postgres://prod-standby",PRISMA_SYNC_DATABASE_URL:"postgres://prod"};
    assert.equal(isProductionDeployment(env),false);
    assert.equal(productionStandbyUrl(env),undefined);
  }
  assert.equal(productionStandbyUrl({VERCEL_ENV:"production",TEMPDB2_DATABASE_URL:"postgres://prod-standby"}),"postgres://prod-standby");
  assert.match(read("src/lib/github-backup-api.ts"),/if\(!isProductionDeployment\(\)\)throw new Error\(PRODUCTION_ONLY_MESSAGE\)/);
  assert.match(read("src/lib/backup-api.ts"),/if\(!isProductionDeployment\(\)\)return/);
});
test("six status cohorts including incomplete reconcile to 100 percent",()=>{
  for(const counts of [[1,1,1,0,0,0],[1,1,1,1,1,1],[2,7,11,23,0,19],[0,1,0,0,0,500]]) {
    const pct=wholePercentages(counts);
    assert.equal(pct.reduce((a,b)=>a+b,0),100);
    assert.ok(pct.every((v,i)=>Number.isInteger(v)&&Math.abs(v-counts[i]/counts.reduce((a,b)=>a+b,0)*100)<1));
  }
  assert.deepEqual(wholePercentages([0,0,0,0,0,0]),[0,0,0,0,0,0]);
});
