/**
 * Change a user's email / delete a user (Pengaturan > User & akses). Run INSIDE
 * the caller's transaction. History is never lost: audit_log.user_id becomes
 * NULL (on delete set null) but keeps user_email; user_sites.granted_by too.
 */
import type { Sql } from "@/lib/db";

export type EmailChange = { ok: true; before: string; otherAccountsUnlinked: string[] } | { ok: false; message: string };

/**
 * New email = the login key for the user's local email/password account. Remove
 * non-credential identity links so none remain attached to the old email; keep
 * the password credential. emailVerified → false (new address). All sessions
 * and pending reset links of that user are revoked.
 */
export async function changeUserEmail(tx: Sql, userId: string, email: string): Promise<EmailChange> {
  const next = email.trim().toLowerCase();
  const rows = await tx<{ email: string }>`select email from "user" where id = ${userId} for update`;
  if (!rows.length) return { ok: false, message: "User tidak ditemukan." };
  const before = rows[0].email;
  if (before.toLowerCase() === next) return { ok: false, message: "Email baru sama dengan email sekarang." };
  const taken = await tx<{ id: string }>`select id from "user" where lower(email) = ${next} and id <> ${userId}`;
  if (taken.length) return { ok: false, message: `Email ${next} sudah dipakai user lain.` };
  await tx`update "user" set email = ${next}, "emailVerified" = false, "updatedAt" = now() where id = ${userId}`;
  const unlinked = await tx<{ providerId: string }>`delete from account where "userId" = ${userId} and "providerId" <> 'credential' returning "providerId"`;
  await tx`delete from session where "userId" = ${userId}`;
  await tx`delete from verification where value = ${userId}`;
  return { ok: true, before, otherAccountsUnlinked: unlinked.map((r) => r.providerId) };
}

export type UserDeleteCounts = { sessions: number; accounts: number; user_sites: number; verifications: number };

/** Sessions, accounts, site access, pending reset links, then the user. */
export async function purgeUser(tx: Sql, userId: string): Promise<UserDeleteCounts> {
  const sessions = await tx<{ id: string }>`delete from session where "userId" = ${userId} returning id`;
  const accounts = await tx<{ id: string }>`delete from account where "userId" = ${userId} returning id`;
  const access = await tx<{ site_id: number }>`delete from user_sites where user_id = ${userId} returning site_id`;
  const verifications = await tx<{ id: string }>`delete from verification where value = ${userId} returning id`;
  await tx`delete from "user" where id = ${userId}`;
  return { sessions: sessions.length, accounts: accounts.length, user_sites: access.length, verifications: verifications.length };
}
