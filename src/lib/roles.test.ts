/**
 * Roles: GUEST reads without login, only ADMIN may change data.
 * (The live HTTP check of the same rules is e2e/roles.e2e.mjs.)
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isAdminUser, isSignUpAllowed, parseAllowedEmails } from "@/lib/access-rules";

const api = readFileSync(new URL("./api.ts", import.meta.url), "utf8");
const fns = [...api.matchAll(/export const (\w+) = createServerFn\(\{ method: "(GET|POST)" \}\)([\s\S]*?)\.handler/g)].map((m) => ({
  name: m[1],
  method: m[2],
  chain: m[3],
}));
const READS = ["getSnapshot", "getRole", "getSignUpStatus"];

describe("server function guards (api.ts)", () => {
  it("finds every server function", () => {
    assert.ok(fns.length >= 16, `found ${fns.length}`);
  });
  it("guest reads need no login", () => {
    for (const name of READS) {
      const fn = fns.find((f) => f.name === name);
      assert.ok(fn, name);
      assert.equal(fn.method, "GET", name);
      assert.doesNotMatch(fn.chain, /adminAuth|authMiddleware/, `${name} must stay public`);
    }
  });
  it("every other server function is a POST behind adminAuth", () => {
    const writes = fns.filter((f) => !READS.includes(f.name));
    assert.ok(writes.length >= 13);
    for (const fn of writes) {
      assert.equal(fn.method, "POST", fn.name);
      assert.match(fn.chain, /\.middleware\(\[adminAuth\]\)/, `${fn.name} must use adminAuth`);
      assert.match(fn.chain, /\.validator\(\w+Schema\)/, `${fn.name} must validate with zod`);
    }
  });
});

describe("who is admin", () => {
  const allowlist = parseAllowedEmails(" Admin@Contoh.id, kedua@contoh.id;bukan-email ");
  it("parses ALLOWED_EMAILS", () => assert.deepEqual(allowlist, ["admin@contoh.id", "kedua@contoh.id"]));
  it("allowlist mode: only listed emails", () => {
    assert.equal(isAdminUser({ allowlist, userId: "u1", email: "ADMIN@contoh.id", ownerId: null }), true);
    assert.equal(isAdminUser({ allowlist, userId: "u2", email: "lain@contoh.id", ownerId: "u2" }), false);
    assert.equal(isAdminUser({ allowlist, userId: "u3", email: null, ownerId: null }), false);
  });
  it("first-account mode: only the owner", () => {
    assert.equal(isAdminUser({ allowlist: [], userId: "u1", email: "a@b.c", ownerId: "u1" }), true);
    assert.equal(isAdminUser({ allowlist: [], userId: "u2", email: "a@b.c", ownerId: "u1" }), false);
    assert.equal(isAdminUser({ allowlist: [], userId: "u2", email: "a@b.c", ownerId: null }), false);
  });
  it("sign-up stays closed", () => {
    assert.equal(isSignUpAllowed({ allowlist, email: "kedua@contoh.id", ownerExists: true }), true);
    assert.equal(isSignUpAllowed({ allowlist, email: "orang@contoh.id", ownerExists: false }), false);
    assert.equal(isSignUpAllowed({ allowlist: [], email: "x@y.z", ownerExists: false }), true);
    assert.equal(isSignUpAllowed({ allowlist: [], email: "x@y.z", ownerExists: true }), false);
  });
});
