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
  if (new URL(request.url).pathname.endsWith("/idle-status")) {
    const { assertSameSiteRequest } = await import("@/lib/auth/isolation.server");
    assertSameSiteRequest();
    const session = await auth.api.getSession({headers:request.headers,query:{disableCookieCache:true}});
    if (!session) return Response.json({active:false,remainingMs:0,warningMs:0},{headers:{"cache-control":"no-store"}});
    const body = await request.json().catch(()=>null);
    const {checkIdleSession}=await import("@/lib/auth/idle.server");
    return Response.json(await checkIdleSession(session.session.id,session.user.id,body?.touch===true),{headers:{"cache-control":"no-store"}});
  }
  const reset = new URL(request.url).pathname.endsWith("/request-password-reset");
  const copy = reset ? request.clone() : null;
  const path = new URL(request.url).pathname;
  const login = path.endsWith("/sign-in/email");
  const logout = path.endsWith("/sign-out");
  const loginCopy = login ? request.clone() : null;
  const prior = logout ? await auth.api.getSession({ headers: request.headers }).catch(() => null) : null;
  const response = await auth.handler(request);
  if (login || (logout && response.ok && prior?.user)) {
    try {
      const { getSql } = await import("@/lib/db");
      const sql = await getSql();
      const body = loginCopy ? await loginCopy.json().catch(() => null) : null;
      const email = login ? (typeof body?.email === "string" ? body.email.trim().toLowerCase().slice(0, 254) : "") : prior?.user.email ?? "";
      const rows = await sql<{id:string}> `select id from "user" where lower(email) = ${email.toLowerCase()} limit 1`;
      const action = logout ? "logout" : response.ok ? "login_berhasil" : "login_gagal";
      const city = request.headers.get("x-vercel-ip-city");
      const location = city ? city.slice(0, 120) : null;
      await sql`insert into audit_log (user_id,user_email,aksi,entitas,ringkasan,after)
        values (${rows[0]?.id ?? null}, ${email || null}, ${action}, 'autentikasi',
        ${(logout ? "Logout manual" : response.ok ? "Login berhasil" : "Login gagal") + (location ? " · " + location : "")},
        ${JSON.stringify({location, status: response.status})}::jsonb)`;
    } catch { console.warn("Authentication audit write failed"); }
  }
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
      GET: async ({ request }) => {
        const blocked=blockSocialAuth(request);if(blocked)return blocked;
        if(new URL(request.url).pathname.endsWith("/get-session")){
          try{
            const session=await auth.api.getSession({headers:request.headers,query:{disableCookieCache:true}});
            if(session?.user?.id&&session.session?.id){const {checkIdleSession}=await import("@/lib/auth/idle.server");if(!(await checkIdleSession(session.session.id,session.user.id)).active)return Response.json(null,{headers:{"cache-control":"no-store"}});}
          }catch{
            // Database/session store down: answer "signed out" instead of a 500
            // body the client misreads as a session (crash reading user.id).
            return Response.json(null,{headers:{"cache-control":"no-store"}});
          }
        }
        return auth.handler(request);
      },
      POST: ({ request }) => handlePost(request),
    },
  },
});
