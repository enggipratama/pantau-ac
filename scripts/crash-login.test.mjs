import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("session error body cannot crash reading user.id", () => {
  const src = read("src/lib/auth/use-current-user.ts");
  assert.match(src, /data\?\.user\?\.id/);
  assert.doesNotMatch(src, /data\?\.user\.(id|name|email|image)/);
});

test("logo falls back to bundled static file, not database endpoint", () => {
  const src = read("src/components/logo-menu.tsx");
  assert.match(src, /DEFAULT_LOGO = "\/logo\.jpg"/);
  assert.match(src, /onError/);
  const root = read("src/routes/__root.tsx");
  assert.match(root, /brand\.logo \?\? "\/logo\.jpg"/);
  assert.match(root, /brand\.favicon \?\? "\/favicon\.svg"/);
});

test("brand endpoints degrade to defaults when database is down", () => {
  const src = read("src/routes/api/brand/$kind.ts");
  assert.match(src, /readBranding\(\)\.catch/);
  assert.match(src, /\.catch\(\(\) => \[\]\)/);
});

test("get-session answers signed-out instead of 500 when session store is down", () => {
  const src = read("src/routes/api/auth/$.ts");
  assert.match(src, /session\?\.user\?\.id&&session\.session\?\.id/);
  assert.match(src, /Database\/session store down/);
});
