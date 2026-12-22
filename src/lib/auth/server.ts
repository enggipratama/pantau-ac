/**
 * Self-hosted Better Auth for THIS app (server-only).
 *
 * Pre-wired for live preview + deploy — do not rewrite this file. To enable
 * local email/password, flip the flag in `./email-password` only (see auth skill).
 *
 * The app runs its own Better Auth at `/api/auth/*`, so the session cookie stays
 * on this app's own origin. Users sign in with this app's email/password
 * accounts; the separate platform gate identity remains available where enabled.
 *
 * Tri-mode:
 *   - Deployed: the deployer injects `BETTER_AUTH_URL` + `DATABASE_URL`, so
 *     email/password auth is persisted in Postgres.
 *   - Sandbox live preview: the app derives the preview's
 *     `https://*.grok-sandbox.com` origin from the request, so email/password
 *     sign-in works (no demo users). Sessions
 *     and identities persist in the embedded PGLite DB (same DB as app data);
 *     the process restart wipes both. Live-preview iframe clients use a bearer
 *     token (partitioned cookies) — see `client.ts`.
 *   - Off (`VITE_AUTH_ENABLED=false`): email/password auth is disabled;
 *     `requireUserId` resolves a dev user with no database configured, and
 *     throws fail-closed once `DATABASE_URL` is set (see `verify.server.ts`).
 *
 * NEVER import this from client code — it pulls in `pg` + the preview session secret +
 * server-only Better Auth internals. The client uses `@/lib/auth/client`;
 * components read the user via `@/lib/auth/use-current-user`; server functions get
 * a verified id via `@/lib/auth/middleware`.
 */
import { betterAuth } from "better-auth";
import { bearer } from "better-auth/plugins";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { getCookie } from "@tanstack/react-start/server";
import { randomBytes } from "node:crypto";
import { Pool } from "pg";
import { ensureDbReady, getPglite, makeFailoverPool } from "../db";
import { emailAndPasswordEnabled } from "./email-password";
import { isAuthConfigured } from "./auth-config";
import { accountDatabaseHooks } from "./account-gate.server";
import { emailConfigured, resetEmail, sendEmail } from "../email.server";
import { GATE_PROVIDER_ID, gateIdentitySessions } from "./gate-session.server";
import { pgliteDialect } from "./pglite-dialect";
import { PREVIEW_ALLOWED_HOSTS } from "./preview";
import {
  vercelPreviewDeploymentOrigin,
  vercelProductionRequestOrigin,
} from "./trusted-origin-policy";

// Kick (and share) PGLite bootstrap as soon as the auth server module loads.
void ensureDbReady();

/**
 * Preview secret must outlive module reloads: PGLite (and its session rows) is
 * stored on `globalThis`, so an HMR re-eval of this file must NOT mint a new
 * signing secret or every existing session becomes invalid mid-dev. Process
 * restart clears both the secret and PGLite together.
 */
const globalAuthRef = globalThis as typeof globalThis & {
  __grokAuthPreviewSecret__?: string;
};
function previewAuthSecret(): string {
  globalAuthRef.__grokAuthPreviewSecret__ ??= randomBytes(32).toString("hex");
  return globalAuthRef.__grokAuthPreviewSecret__;
}

/** Read an env var, treating empty/whitespace as unset. */
const env = (key: string): string | undefined => {
  const value = process.env[key]?.trim();
  return value ? value : undefined;
};

// Explicit off-switch. The deployer sets `VITE_AUTH_ENABLED=true` when it
// provisions auth; set it to "false" to force auth off everywhere (dev user).
const authDisabled = env("VITE_AUTH_ENABLED") === "false";

/** True when app authentication is active; independent of external providers. */
export const authConfigured = isAuthConfigured(authDisabled, emailAndPasswordEnabled);

// This app's own Better Auth origin. When deployed the deployer injects the
// public URL. In the sandbox live preview there's no fixed URL (each preview gets
// a dynamic `*.grok-sandbox.com` host), so we hand Better Auth a dynamic baseURL:
// it derives the origin per-request from the (proxied) host, validated against the
// preview allowlist, so auth requests use the current preview's exact origin.
const explicitBaseURL = env("BETTER_AUTH_URL");
// Explicit `string[]` (not a readonly tuple) — Better Auth's DynamicBaseURLConfig
// requires a mutable `allowedHosts: string[]`.
const previewAllowedHosts: string[] = [...PREVIEW_ALLOWED_HOSTS];
// Local `npm run dev` (port 8080 contract). Browsers may send Origin as any of
// these for the same server — trusting only `localhost` rejects `127.0.0.1` and
// breaks email/password with "Invalid origin".
const LOCAL_DEV_ORIGINS: string[] = [
  "http://localhost:8080",
  "http://127.0.0.1:8080",
  "http://[::1]:8080",
];
const baseURL = explicitBaseURL ?? {
  // Include loopback hosts so dynamic baseURL resolves for local email/password
  // (not only the preview wildcard).
  allowedHosts: [...previewAllowedHosts, "localhost", "127.0.0.1", "[::1]"],
  // `auto` → trust both http:// and https:// expansions of allowedHosts
  // (preview is https; local dev is http).
  protocol: "auto" as const,
  fallback: "http://localhost:8080",
};

// Origins Better Auth accepts on credentialed POSTs (sign-up/sign-in, etc.).
// Missing entries here surface as FORBIDDEN "Invalid origin".
const configuredTrustedOrigins: string[] = explicitBaseURL
  ? [explicitBaseURL, ...LOCAL_DEV_ORIGINS]
  : [
      // Host wildcards (matched against Origin's host)
      ...previewAllowedHosts,
      // Full-origin wildcards (matched against Origin)
      ...previewAllowedHosts.flatMap((host) => [`https://${host}`, `http://${host}`]),
      ...LOCAL_DEV_ORIGINS,
    ];
const isVercel = env("VERCEL") === "1";
const vercelEnvironment = env("VERCEL_ENV");
// Preview: trust only this deployment's exact system-provided URL and stable
// branch alias, never a wildcard or origin supplied by the browser. Production
// aliases are handled separately below and remain unavailable to previews.
const vercelPreviewOrigins = [
  vercelPreviewDeploymentOrigin(env("VERCEL_URL"), isVercel, vercelEnvironment),
  vercelPreviewDeploymentOrigin(env("VERCEL_BRANCH_URL"), isVercel, vercelEnvironment),
];
const isVercelProduction = isVercel && vercelEnvironment === "production";
// Vercel routes project domains to the deployment. Trust only the exact HTTPS
// origin of the request received by this production deployment; do not trust a
// client-supplied Origin/Host header or a broad domain wildcard. This lets newly
// attached production domains work without maintaining a second domain list.
const trustedOrigins = async (request?: Request) => [
  ...configuredTrustedOrigins,
  ...vercelPreviewOrigins,
  vercelProductionRequestOrigin(request, isVercelProduction),
];

const databaseUrl = env("DATABASE_URL");

// Real Postgres when `DATABASE_URL` is set (deployed apps), else the app's
// embedded PGLite (preview) via a Kysely dialect — so Better Auth persists to the
// SAME DB as app data, including email/password users. Both use the Better Auth
// schema from `migrations/auth/0001_auth.sql`, copied into `migrations/` when
// the app turns sign-in on.
const database = databaseUrl
  ? makeFailoverPool(Pool, databaseUrl)
  : { dialect: pgliteDialect(() => getPglite()), type: "postgres" as const };

/** Session token cookie name for this app's Better Auth session. */
export const SESSION_TOKEN_COOKIE = "__Host-grok-auth.session_token";

export const auth = betterAuth({
  baseURL,
  // Deployed apps inject BETTER_AUTH_SECRET. Preview: process-stable secret on
  // globalThis so HMR doesn't invalidate PGLite-backed sessions (see above).
  secret: env("BETTER_AUTH_SECRET") ?? previewAuthSecret(),
  database,

  // CSRF / origin check for credentialed auth POSTs (email sign-up/sign-in, …).
  // See `trustedOrigins` construction above — must cover live preview hosts AND
  // local loopback variants, or clients get "Invalid origin".
  trustedOrigins,

  // Keep the platform gate identity trusted for its zero-click session bridge;
  // ordinary app sign-in remains email/password.
  account: {
    encryptOAuthTokens: true,
    accountLinking: {
      enabled: true,
      trustedProviders: [GATE_PROVIDER_ID],
      requireLocalEmailVerified: false,
    },
  },

  // Do not serialize user.profile.image (base64 avatar) into signed session cookies.
  // Better Auth cookieCache can exceed Vercel request header limits (494) after
  // an avatar upload. Keep sessions in Postgres, session cookie token only.
  session: { cookieCache: { enabled: false } },

  // Local email/password — toggled only via `./email-password` (not a plugin).
  ...(emailAndPasswordEnabled
    ? {
        emailAndPassword: {
          enabled: true,
          // This app: no public sign-up (see account-gate.server.ts); password
          // reset by email is enabled only when mail delivery is configured.
          revokeSessionsOnPasswordReset: true,
          resetPasswordTokenExpiresIn: 30 * 60,
          ...(emailConfigured()
            ? {
                sendResetPassword: async ({ user, url }: { user: { email: string }; url: string }) => {
                  const { readBranding } = await import("../session-api");
                  await sendEmail({ to: user.email, ...resetEmail(await readBranding(), url) });
                },
              }
            : {}),
          onPasswordReset: async ({ user }: { user: { id: string } }) => {
            const { getSql } = await import("../db");
            const sql = await getSql();
            await sql`update "user" set must_change_password = false where id = ${user.id}`;
            const { notifyPasswordChanged } = await import("@/lib/email.server");
    await notifyPasswordChanged(user.id, "reset");
          },
        },
      }
    : {}),

  // Users and sessions are gated: only super-admin-created accounts (or the very
  // first account), and no session for a deactivated user.
  databaseHooks: accountDatabaseHooks,

  // Login brute-force limit. Stored in Postgres ("rateLimit" table, migration
  // 0007) because in-memory counters do not survive serverless instances.
  rateLimit: {
    // AUTH_RATE_LIMIT=off only works on the local PGLite database (tests), never with DATABASE_URL.
    enabled: !(env("AUTH_RATE_LIMIT") === "off" && !databaseUrl),
    storage: "database",
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-up/email": { window: 60, max: 3 },
      "/request-password-reset": { window: 300, max: 3 },
      "/reset-password": { window: 300, max: 5 },
      "/change-password": { window: 60, max: 5 },
    },
  },

  // `__Host-` prefixed cookies: the browser REFUSES any same-named cookie that
  // carries a `Domain` attribute, so a sibling `*.grok.me` app cannot "toss" a
  // `Domain=.grok.me` session cookie onto this app. `__Host-` requires Secure +
  // Path=/ + no Domain; Better Auth otherwise uses `__Secure-` (which permits
  // Domain), so we drop its auto prefix (`useSecureCookies: false`) and set
  // Secure + the names ourselves. (Browsers allow Secure cookies on
  // `http://localhost`, so local dev still works.)
  advanced: {
    useSecureCookies: false,
    defaultCookieAttributes: { secure: true, sameSite: "lax", path: "/" },
    cookies: {
      session_token: { name: SESSION_TOKEN_COOKIE },
      session_data: { name: "__Host-grok-auth.session_data" },
      account_data: { name: "__Host-grok-auth.account_data" },
      dont_remember: { name: "__Host-grok-auth.dont_remember" },
    },
  },

  plugins: [
    gateIdentitySessions(),

    // Accept `Authorization: Bearer <session-token>` as an alternative to the
    // cookie. Needed for the LIVE PREVIEW: the app runs in an embedded iframe
    // where cookies are partitioned, so after email/password sign-in it uses a
    // bearer token instead (see `client.ts`). The hook only
    // fires when an Authorization header is present, so the cookie path
    // (deployed apps) is unaffected.
    bearer(),

    // Bridges Better Auth's Set-Cookie into TanStack Start responses. MUST be
    // last so it runs after every other plugin's hooks.
    tanstackStartCookies(),
  ],
});

export function readSessionToken(): string | null {
  return getCookie(SESSION_TOKEN_COOKIE) ?? null;
}
