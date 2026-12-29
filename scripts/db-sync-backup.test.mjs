import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("daily backup syncs Neon dump to Prisma standby only", () => {
  const wf = read(".github/workflows/production-database-backup.yml");
  assert.match(wf, /Sync standby Prisma Postgres from backup/);
  assert.match(wf, /if: github.ref == 'refs\/heads\/main'/);
  assert.match(wf, /Prisma standby sync confirmed[\s\S]*steps\.sync_prisma\.outputs\.synced == 'true'/);
  assert.ok(wf.indexOf('pg_restore --dbname')<wf.indexOf('echo "synced=true"'));
  assert.match(read(".github/workflows/backup-restore-test.yml"), /if: github.ref == 'refs\/heads\/main'/);
  assert.match(wf, /secrets\.PRISMA_SYNC_DATABASE_URL \|\| secrets\.TEMP_RESTORE_DATABASE_URL/);
  assert.match(wf, /host\.endswith\("\.db\.prisma\.io"\)/);
  assert.match(wf, /target equals source/);
  assert.match(wf, /pg_restore .*--clean --if-exists --no-owner --no-acl --schema=public/);
  // Artifact is uploaded before the sync overwrites the standby.
  assert.ok(wf.indexOf("Save encrypted backup") < wf.indexOf("Sync standby"));
  // Plaintext dump is always shredded, even when sync fails.
  assert.match(wf, /Remove unencrypted dump[\s\S]*if: always\(\)/);
});

test("backup page shows database status indicator without leaking hosts", () => {
  const ui = read("src/routes/_app/pengaturan.tsx");
  assert.match(ui, /Status database/);
  assert.match(ui, /Sinkron mengikuti backup 03.00 WITA/);
  assert.match(ui, /Sinkron terverifikasi/);assert.match(ui, /Waktu sinkron belum terverifikasi/);
  assert.match(ui, /dbStatus.failoverEnabled/);
  const api = read("src/lib/github-backup-api.ts");
  assert.match(api, /getDatabaseStatus/);
  assert.match(api, /productionStandbyUrl\(\)/);assert.match(api, /completed_at/);assert.match(api, /confirmed\?\.conclusion==="success"/);assert.match(api, /isProductionDeployment\(\)/);
  assert.doesNotMatch(api, /hostname:|\.hostname,/);
});
