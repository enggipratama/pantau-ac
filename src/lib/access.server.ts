/**
 * Who may use Pantau AC (server-only).
 *
 * Signing in only proves who someone is; this file decides whether that person
 * is an ADMIN who may change the monitoring data (reading is public). Two modes, picked by one env var:
 *
 * - `ALLOWED_EMAILS` set (comma/space separated, case-insensitive): only those
 *   emails may sign up with email+password and only those accounts get access.
 *   This is the recommended mode for the deployed app.
 * - `ALLOWED_EMAILS` empty/unset: "first account is the owner". Email sign-up is
 *   open only while no email+password account exists; the oldest email+password
 *   account is the only one with access. Every later sign-up is refused.
 *
 * Accounts that arrive another way (Grok gate identity, Google, X) never become
 * the owner by being first; they only get in when their email is allowlisted.
 */
import { getSql, type Sql } from "@/lib/db";
import { isAdminUser, isSignUpAllowed, parseAllowedEmails } from "@/lib/access-rules";

export class ForbiddenError extends Error {
  readonly status = 403;
  constructor() {
    super("Forbidden");
    this.name = "ForbiddenError";
  }
}

export function allowedEmails(raw = process.env.ALLOWED_EMAILS): string[] {
  return parseAllowedEmails(raw);
}

export type AccessMode = "allowlist" | "first-account";

export function accessMode(): AccessMode {
  return allowedEmails().length > 0 ? "allowlist" : "first-account";
}

async function ownerUserId(sql: Sql): Promise<string | null> {
  const rows = await sql<{ id: string }>`
    select u.id from "user" u
    where exists (select 1 from "account" a where a."userId" = u.id and a."providerId" = 'credential')
    order by u."createdAt" asc, u.id asc
    limit 1`;
  return rows[0]?.id ?? null;
}

/** True when this user id is an ADMIN (may change data). */
export async function isMember(userId: string): Promise<boolean> {
  const sql = await getSql();
  const allowlist = allowedEmails();
  if (allowlist.length > 0) {
    const rows = await sql<{ email: string }>`select email from "user" where id = ${userId}`;
    return isAdminUser({ allowlist, userId, email: rows[0]?.email ?? null, ownerId: null });
  }
  return isAdminUser({ allowlist, userId, email: null, ownerId: await ownerUserId(sql) });
}

export async function assertMember(userId: string): Promise<void> {
  if (!(await isMember(userId))) throw new ForbiddenError();
}

/** Whether an email+password sign-up for `email` should be let through. */
export async function signUpAllowed(email: string): Promise<boolean> {
  const allowlist = allowedEmails();
  if (allowlist.length > 0) return isSignUpAllowed({ allowlist, email, ownerExists: false });
  const sql = await getSql();
  return isSignUpAllowed({ allowlist, email, ownerExists: (await ownerUserId(sql)) !== null });
}

/** What the sign-in page may say about sign-up, without leaking the allowlist. */
export async function signUpStatus(): Promise<{ mode: AccessMode; open: boolean }> {
  const mode = accessMode();
  if (mode === "allowlist") return { mode, open: true };
  const sql = await getSql();
  return { mode, open: (await ownerUserId(sql)) === null };
}
