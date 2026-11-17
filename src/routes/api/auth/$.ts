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

/**
 * Outside Grok App Builder (e.g. a plain Vercel deploy) there is no per-app
 * `GROK_AUTH_*` broker client, so Pantau AC signs in with email + password only.
 * Refuse the broker OAuth routes there instead of letting them fall back to the
 * template's preview client.
 */
const brokerConfigured = Boolean(process.env.GROK_AUTH_CLIENT_ID?.trim());
const OAUTH_PATH = /\/api\/auth\/(sign-in\/(oauth2|social)|oauth2\/|callback\/|link-social)/;

function blockOAuth(request: Request): Response | null {
  if (brokerConfigured) return null;
  if (!OAUTH_PATH.test(new URL(request.url).pathname)) return null;
  return Response.json({ code: "EMAIL_PASSWORD_ONLY", message: "Masuk hanya dengan email dan kata sandi." }, { status: 404 });
}

export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: {
      GET: ({ request }) => blockOAuth(request) ?? auth.handler(request),
      POST: async ({ request }) => blockOAuth(request) ?? (await guardSignUp(request)) ?? auth.handler(request),
    },
  },
});
