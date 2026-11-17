import assert from "node:assert/strict";
import { test } from "node:test";
import { isAuthConfigured } from "./auth-config.ts";

test("email/password keeps app auth configured without external provider credentials", () => {
  assert.equal(isAuthConfigured(false, true), true);
});

test("the explicit auth off-switch still disables app auth", () => {
  assert.equal(isAuthConfigured(true, true), false);
});

test("auth is not configured when email/password is disabled", () => {
  assert.equal(isAuthConfigured(false, false), false);
});
