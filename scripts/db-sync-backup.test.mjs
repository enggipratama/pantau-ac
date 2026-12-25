import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("daily backup syncs Neon dump to Prisma standby only", () => {
  const wf = read(".github/workflows/production-database-backup.yml");
  assert.match(wf, /Sync standby Prisma Postgres from backup/);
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
  assert.match(ui, /Jadwal sinkron cadangan: 03.00 WITA/);
  assert.match(ui, /Waktu sinkron aktual tidak tersedia/);
  assert.match(ui, /dbStatus.failoverEnabled/);
  const api = read("src/lib/github-backup-api.ts");
  assert.match(api, /getDatabaseStatus/);
  assert.match(api, /TEMPDB2_DATABASE_URL/);
  assert.doesNotMatch(api, /hostname:|\.hostname,/);
});
