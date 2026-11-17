import assert from "node:assert/strict";
import test from "node:test";
import { vercelProductionRequestOrigin } from "./trusted-origin-policy.ts";

test("trusts only the exact HTTPS request origin in Vercel production", () => {
  const request = new Request("https://www.mektek.site/api/auth/sign-in/email");
  assert.equal(vercelProductionRequestOrigin(request, true), "https://www.mektek.site");
});

test("does not copy a caller-supplied Origin header into the trust list", () => {
  const request = new Request("https://www.mektek.site/api/auth/sign-in/email", {
    headers: { origin: "https://attacker.example" },
  });
  assert.equal(vercelProductionRequestOrigin(request, true), "https://www.mektek.site");
  assert.notEqual(vercelProductionRequestOrigin(request, true), request.headers.get("origin"));
});

test("does not add dynamic origins outside Vercel production", () => {
  const request = new Request("https://www.mektek.site/api/auth/sign-in/email");
  assert.equal(vercelProductionRequestOrigin(request, false), null);
  assert.equal(vercelProductionRequestOrigin(undefined, true), null);
});

test("rejects insecure, local, and malformed request URLs", () => {
  assert.equal(
    vercelProductionRequestOrigin(new Request("http://www.mektek.site/api/auth/sign-in/email"), true),
    null,
  );
  assert.equal(vercelProductionRequestOrigin(new Request("https://localhost/api/auth/sign-in/email"), true), null);
  assert.equal(vercelProductionRequestOrigin({ url: "not a URL" } as Request, true), null);
});
