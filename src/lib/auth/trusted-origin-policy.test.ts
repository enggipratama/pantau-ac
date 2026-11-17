import assert from "node:assert/strict";
import test from "node:test";
import {
  vercelPreviewDeploymentOrigin,
  vercelProductionRequestOrigin,
} from "./trusted-origin-policy.ts";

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

test("trusts only exact Vercel preview deployment and branch URLs", () => {
  const deploymentUrl = "pantau-8geoiv4ih-enggipratamas-projects.vercel.app";
  const branchUrl = "pantau-ac-git-chore-upgrade-bette-d9c986-enggipratamas-projects.vercel.app";
  assert.equal(
    vercelPreviewDeploymentOrigin(deploymentUrl, true, "preview"),
    `https://${deploymentUrl}`,
  );
  assert.equal(vercelPreviewDeploymentOrigin(branchUrl, true, "preview"), `https://${branchUrl}`);
});

test("does not trust preview URLs outside Vercel or in production", () => {
  const deploymentUrl = "pantau-8geoiv4ih-enggipratamas-projects.vercel.app";
  assert.equal(vercelPreviewDeploymentOrigin(deploymentUrl, false, "preview"), null);
  assert.equal(vercelPreviewDeploymentOrigin(deploymentUrl, true, "production"), null);
});

test("rejects arbitrary hosts and non-origin VERCEL_URL values", () => {
  assert.equal(vercelPreviewDeploymentOrigin("attacker.example", true, "preview"), null);
  assert.equal(
    vercelPreviewDeploymentOrigin("http://preview.vercel.app", true, "preview"),
    null,
  );
  assert.equal(
    vercelPreviewDeploymentOrigin("preview.vercel.app/path", true, "preview"),
    null,
  );
});

test("rejects insecure, local, and malformed request URLs", () => {
  assert.equal(
    vercelProductionRequestOrigin(new Request("http://www.mektek.site/api/auth/sign-in/email"), true),
    null,
  );
  assert.equal(vercelProductionRequestOrigin(new Request("https://localhost/api/auth/sign-in/email"), true), null);
  assert.equal(vercelProductionRequestOrigin({ url: "not a URL" } as Request, true), null);
});
