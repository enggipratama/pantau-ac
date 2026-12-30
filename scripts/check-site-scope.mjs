#!/usr/bin/env node
// @ts-check
/**
 * Site-scope check (multi-site). Fails when a query touches a site data table
 * without `site_id`, so a forgotten filter cannot leak another site's rows.
 *
 * Scans src/lib/*.ts (not tests). For every SQL template/string that reads or
 * writes units/components/problems/categories/events, the statement must mention
 * `site_id` (or join through a table that does). Settings statements that copy
 * masters between sites name site_id explicitly too.
 *
 *   node scripts/check-site-scope.mjs   (exit 1 on findings)
 */
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const TABLES = ["units", "components", "problems", "categories", "events", "ps_service_plans", "ps_service_mechanics", "pica_cases", "post_service_reviews", "employee_biodata", "work_categories", "part_backlogs", "backlog_updates", "backlog_receipts", "event_mechanics", "event_mechanic_reviews"];
const STATEMENT = /`([^`]*?\b(?:select|insert into|update|delete from)\b[^`]*?)`/gis;

/** @param {string} text @param {string} [file] */
export function unscopedStatements(text,file) {
  const out = [];
  for (const m of text.matchAll(STATEMENT)) {
    const sql = m[1];
    const touches = TABLES.some((t) => new RegExp(`\\b(?:from|into|update|join)\\s+${t}\\b`, "i").test(sql));
    if (!touches) continue;
    if (/site_id/i.test(sql)) continue;
    const normalized=sql.replace(/\s+/g," ").trim();
    // Only the two count-only global deletion guards are intentional. They
    // protect historical records anywhere and run after a superadmin check.
    if(file==="api.ts"&&text.includes('if (a.role !== "superadmin") return fail("Hanya Superadmin yang dapat menghapus master karyawan.")')&&
       ["select count(*)::int as count from event_mechanics where employee_id=${data.id}","select count(*)::int as count from event_mechanic_reviews where verified_employee_id=${data.id} or suggested_employee_id=${data.id}"].includes(normalized))continue;
    out.push(normalized.slice(0,140));
  }
  return out;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "lib");
  const files = readdirSync(root).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"));
  let bad = 0;
  for (const f of files) {
    for (const sql of unscopedStatements(readFileSync(join(root, f), "utf8"),f)) {
      console.error(`[site-scope] ${f}: ${sql}`);
      bad += 1;
    }
  }
  if (bad) {
    console.error(`[site-scope] ${bad} statement(s) without site_id`);
    process.exit(1);
  }
  console.log(`[site-scope] ok (${files.length} files)`);
}
