import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { unscopedStatements } from "./check-site-scope.mjs";

test("flags a data query without site_id", () => {
  assert.equal(unscopedStatements("sql`select * from events where id = ${id}`").length, 1);
  assert.equal(unscopedStatements("tx`delete from units where cn_unit = ${cn}`").length, 1);
  assert.equal(unscopedStatements("tx`update components set nama = ${n} where id = ${id}`").length, 1);
});

test("accepts scoped queries and unrelated tables", () => {
  assert.equal(unscopedStatements("sql`select * from events where site_id = ${s} and id = ${id}`").length, 0);
  assert.equal(unscopedStatements('sql`select email from "user" where id = ${id}`').length, 0);
  assert.equal(unscopedStatements("sql`select key, value from app_settings`").length, 0);
});

test("the app source is clean", () => {
  const out = execFileSync(process.execPath, [new URL("./check-site-scope.mjs", import.meta.url).pathname], { encoding: "utf8" });
  assert.match(out, /\[site-scope\] ok/);
});
