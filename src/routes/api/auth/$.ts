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

export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: {
      GET: ({ request }) => auth.handler(request),
      POST: async ({ request }) => (await guardSignUp(request)) ?? auth.handler(request),
    },
  },
});
