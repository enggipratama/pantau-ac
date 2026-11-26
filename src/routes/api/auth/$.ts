import { createFileRoute } from "@tanstack/react-router";
import { auth } from "@/lib/auth/server";

/**
 * Better Auth at /api/auth/*. Email sign-up is closed except for who
 * `access.server.ts` lets in (allowlist, or the very first account).
 */
async function guardSignUp(request: Request): Promise<Response | null> {
  const path = new URL(request.url).pathname;
  if (request.method !== "POST" || !path.endsWith("/sign-up/email")) return null;
  let email = "";
  try {
    const body = (await request.clone().json()) as { email?: unknown };
    email = typeof body.email === "string" ? body.email : "";
  } catch {
    email = "";
  }
  const { signUpAllowed } = await import("@/lib/access.server");
  if (email && (await signUpAllowed(email))) return null;
  return Response.json(
    { code: "SIGN_UP_CLOSED", message: "Pendaftaran ditutup. Minta admin menambahkan email Anda." },
    { status: 403 },
  );
}

/** Social/OAuth sign-in is not configured; only email/password is supported. */
const SOCIAL_AUTH_PATH = /\/api\/auth\/(sign-in\/(oauth2|social)|oauth2\/|callback\/|link-social)/;

function blockSocialAuth(request: Request): Response | null {
  if (!SOCIAL_AUTH_PATH.test(new URL(request.url).pathname)) return null;
  return Response.json(
    { code: "SOCIAL_LOGIN_DISABLED", message: "Masuk hanya dengan email dan kata sandi." },
    { status: 404 },
  );
}

// Check account status only after Better Auth has processed the request,
// including its existing database-backed rate limit and origin checks.
async function handlePost(request: Request): Promise<Response> {
  const blocked = blockSocialAuth(request) ?? (await guardSignUp(request));
  if (blocked) return blocked;
  const reset = new URL(request.url).pathname.endsWith("/request-password-reset");
  const copy = reset ? request.clone() : null;
  const response = await auth.handler(request);
  if (!copy || !response.ok) return response;
  const body = await copy.json().catch(() => null) as { email?: unknown } | null;
  if (typeof body?.email !== "string") return response;
  const { getSql } = await import("@/lib/db");
  const sql = await getSql();
  const rows = await sql<{ id: string }>`select id from "user" where lower(email) = ${body.email.trim().toLowerCase()} limit 1`;
  if (rows.length) return response;
  const headers = new Headers(response.headers);
  headers.delete("content-length");
  headers.set("content-type", "application/json");
  headers.set("cache-control", "no-store");
  return new Response(JSON.stringify({ code: "EMAIL_NOT_REGISTERED", message: "Email tidak terdaftar." }), { status: 404, headers });
}

export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: {
      GET: ({ request }) => blockSocialAuth(request) ?? auth.handler(request),
      POST: ({ request }) => handlePost(request),
    },
  },
});
