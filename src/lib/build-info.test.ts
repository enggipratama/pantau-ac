import assert from "node:assert/strict";
import test from "node:test";
import { APP_VERSION, createBuildInfo, versionLabel, buildDateLabel } from "./build-info.ts";

const sha = "0123456789abcdef0123456789abcdef01234567";
const time = "2026-12-05T12:00:00.000Z";
test("production and development identify the actual build independently", () => {
  const prod = createBuildInfo({ VERCEL_ENV: "production", VERCEL_GIT_COMMIT_SHA: sha }, time);
  const dev = createBuildInfo({ VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "development", VERCEL_GIT_COMMIT_SHA: sha }, time);
  assert.equal(versionLabel(prod), "v" + APP_VERSION);
  assert.equal(versionLabel(dev), "v" + APP_VERSION + "-dev");
  assert.equal(prod.commit, "01234567");
  assert.equal(dev.builtAt, time);
  assert.match(buildDateLabel(time), /20[.:]00.*WITA/);
});
test("preview and local builds never impersonate production; missing metadata stays unknown", () => {
  const preview = createBuildInfo({ VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "feature", VERCEL_GIT_COMMIT_SHA: "invalid" }, time);
  const local = createBuildInfo({}, time);
  assert.equal(versionLabel(preview), "v" + APP_VERSION + "-preview");
  assert.equal(versionLabel(local), "v" + APP_VERSION + "-local");
  assert.equal(preview.commit, null);
  assert.equal(local.commit, null);
  assert.equal(buildDateLabel(null), "Tidak tersedia");
  assert.equal(buildDateLabel("invalid"), "Tidak tersedia");
  assert.equal(createBuildInfo({ GITHUB_SHA: sha }, time).commit, "01234567");
});
