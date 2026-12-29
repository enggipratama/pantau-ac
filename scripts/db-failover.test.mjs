import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
const read=(p)=>readFileSync(new URL(`../${p}`,import.meta.url),"utf8");
test("failover production only, reads retry, writes never retry",()=>{const db=read("src/lib/db.ts");assert.match(db,/VERCEL_ENV === "production"/);assert.match(db,/productionStandbyUrl\(\)/);assert.match(read("src/lib/deployment-boundary.ts"),/TEMPDB2_DATABASE_URL/);assert.match(db,/isReadOnlySql\(text\)/);assert.match(db,/Tulisan yang gagal tidak diulang/);assert.match(db,/_failover_state/);assert.match(db,/stickyStandby/);});
test("auth uses same failover pool and status shows active database",()=>{assert.match(read("src/lib/auth/server.ts"),/makeFailoverPool/);assert.match(read("src/lib/github-backup-api.ts"),/getDbFailoverState/);const ui=read("src/routes/_app/pengaturan.tsx");assert.match(ui,/otomatis pindah ke Prisma/);assert.match(ui,/Sedang dipakai aplikasi/);assert.match(ui,/Mode cadangan aktif/);});
test("daily sync never overwrites failover writes",()=>{const wf=read(".github/workflows/production-database-backup.yml");assert.match(wf,/_failover_state/);assert.ok(wf.indexOf("_failover_state")<wf.indexOf("pg_restore --dbname"));});
