import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import {demoSchemaSql} from "./create-synthetic-demo.mjs";
test("synthetic demo never loads original seeded unit codes or work records",()=>{
 const source=readFileSync(new URL("../migrations/0002_ac_monitoring.sql",import.meta.url),"utf8");
 const schema=demoSchemaSql("0002_ac_monitoring.sql",source);
 assert.match(schema,/create table if not exists units/);
 assert.doesNotMatch(schema,/insert into units|SIS MACO|DT090-0617/);
 assert.equal(demoSchemaSql("0004_hm_optional.sql","dummy"),"alter table events alter column hm drop not null;");
 assert.throws(()=>demoSchemaSql("0002_ac_monitoring.sql","no seed boundary"));
});
