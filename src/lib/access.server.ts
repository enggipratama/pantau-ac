/**
 * Who may see and change what (server-only). Every page needs a signed-in,
 * ACTIVE account; access is per site (see `site-rules.ts`).
 *
 * Every server function starts with exactly one of:
 *   requireSite(userId, kode, "read" | "write")  – site data
 *   requireSuperAdmin(userId)                   – Pengaturan
 *   requireCompare(userId)                      – cross-site read (superadmin, viewer_all)
 *   requireViewer(userId)                       – the caller's own account
 * `scripts/check-site-scope.mjs` fails the build-time tests when one is missing.
 * The site id used by queries ALWAYS comes from the result, never from input.
 */
import { setResponseStatus } from "@tanstack/react-start/server";
import { getSql, type Sql } from "@/lib/db";
import {
  firstAccountAllowed,
  parseSuperAdminEmails,
  canCompare,
  canRead,
  canWrite,
  effectiveRole,
  visibleSites,
  type EffectiveRole,
  type GlobalRole,
  type SiteRef,
  type SiteRole,
  type Viewer,
} from "@/lib/site-rules";

export class ForbiddenError extends Error {
  readonly status = 403;
  constructor(readonly reason: "forbidden" | "password_change" | "inactive" = "forbidden") {
    // The message is the client contract (`authErrorKind`).
    super(reason === "password_change" ? "PasswordChangeRequired" : "Forbidden");
    this.name = "ForbiddenError";
  }
}

/** Build the 403 and mark the HTTP response 403 too (server-fn errors are otherwise sent as 200). */
function forbid(reason?: "forbidden" | "password_change" | "inactive"): ForbiddenError {
  try {
    setResponseStatus(403);
  } catch {
    // Outside a request (unit tests): the error alone is enough.
  }
  return new ForbiddenError(reason);
}

type UserRow = {
  id: string;
  email: string;
  name: string;
  global_role: GlobalRole;
  aktif: boolean;
  must_change_password: boolean;
};

export async function loadViewer(sql: Sql, userId: string): Promise<Viewer | null> {
  const rows = await sql<UserRow>`select id, email, name, global_role, aktif, must_change_password from "user" where id = ${userId}`;
  const r = rows[0];
  if (!r) return null;
  return {
    id: r.id,
    email: r.email,
    name: r.name,
    globalRole: r.global_role ?? null,
    aktif: Boolean(r.aktif),
    mustChangePassword: Boolean(r.must_change_password),
  };
}

export async function grantsOf(sql: Sql, userId: string): Promise<Map<number, SiteRole>> {
  const rows = await sql<{ site_id: number; role: SiteRole }>`select site_id, role from user_sites where user_id = ${userId}`;
  return new Map(rows.map((r) => [Number(r.site_id), r.role]));
}

export type SiteRow = SiteRef & { lokasi: string };

export async function allSites(sql: Sql): Promise<SiteRow[]> {
  const rows = await sql<{ id: number; kode: string; nama: string; lokasi: string; aktif: boolean }>`
    select id, kode, nama, lokasi, aktif from sites order by nama, id`;
  return rows.map((r) => ({ id: Number(r.id), kode: r.kode, nama: r.nama, lokasi: r.lokasi, aktif: Boolean(r.aktif) }));
}

/** The signed-in caller's account; inactive → 403, pending password change → 403 unless allowed. */
export async function requireViewer(userId: string, opts: { allowPasswordChange?: boolean } = {}): Promise<Viewer> {
  const sql = await getSql();
  const viewer = await loadViewer(sql, userId);
  if (!viewer || !viewer.aktif) throw forbid("inactive");
  if (viewer.mustChangePassword && !opts.allowPasswordChange) throw forbid("password_change");
  return viewer;
}

export type SiteAccess = { viewer: Viewer; site: SiteRow; role: EffectiveRole };

/**
 * Resolve `kode` for the caller. Unknown site, inactive site, or no grant → the
 * SAME 403, so a caller cannot probe which sites exist.
 */
export async function requireSite(userId: string, kode: unknown, need: "read" | "write"): Promise<SiteAccess> {
  const viewer = await requireViewer(userId);
  if (typeof kode !== "string" || !kode) throw forbid();
  const sql = await getSql();
  const rows = await sql<{ id: number; kode: string; nama: string; lokasi: string; aktif: boolean }>`
    select id, kode, nama, lokasi, aktif from sites where kode = ${kode}`;
  const r = rows[0];
  if (!r) throw forbid();
  const site: SiteRow = { id: Number(r.id), kode: r.kode, nama: r.nama, lokasi: r.lokasi, aktif: Boolean(r.aktif) };
  const role = effectiveRole(viewer, site, await grantsOf(sql, userId));
  if (!canRead(role) || (need === "write" && !canWrite(role)) || role === null) throw forbid();
  return { viewer, site, role };
}

export async function requireSuperAdmin(userId: string): Promise<Viewer> {
  const viewer = await requireViewer(userId);
  if (viewer.globalRole !== "superadmin") throw forbid();
  return viewer;
}

export async function requireCompare(userId: string): Promise<Viewer> {
  const viewer = await requireViewer(userId);
  if (!canCompare(viewer)) throw forbid();
  return viewer;
}

/** Sites this caller may open, with the role on each. */
export async function sitesFor(viewer: Viewer): Promise<Array<SiteRow & { role: EffectiveRole }>> {
  const sql = await getSql();
  const grants = await grantsOf(sql, viewer.id);
  const sites = await allSites(sql);
  return visibleSites(viewer, sites, grants).map((site) => ({ ...site, role: effectiveRole(viewer, site, grants) as EffectiveRole }));
}

export type AuditEntry = {
  viewer: Pick<Viewer, "id" | "email">;
  siteId: number | null;
  aksi: string;
  entitas: string;
  entitasId?: string | number | null;
  ringkasan: string;
  before?: unknown;
  after?: unknown;
};

/** One audit row, in the caller's transaction. Never pass passwords, hashes or tokens. */
export async function audit(sql: Sql, e: AuditEntry): Promise<void> {
  await sql`insert into audit_log (user_id, user_email, site_id, aksi, entitas, entitas_id, ringkasan, before, after)
    values (${e.viewer.id}, ${e.viewer.email}, ${e.siteId}, ${e.aksi}, ${e.entitas}, ${e.entitasId == null ? null : String(e.entitasId)},
      ${e.ringkasan}, ${e.before === undefined ? null : JSON.stringify(e.before)}::jsonb, ${e.after === undefined ? null : JSON.stringify(e.after)}::jsonb)`;
}

/**
 * Email+password sign-up over HTTP: only the very first account of a fresh
 * install (it becomes the super admin), and only for an email listed in
 * SUPER_ADMIN_EMAILS (fail closed when unset). Everyone else is created by a
 * super admin in Pengaturan.
 */
export async function signUpAllowed(email: string): Promise<boolean> {
  const sql = await getSql();
  const rows = await sql<{ n: number }>`select count(*)::int as n from "user"`;
  return firstAccountAllowed(email, Number(rows[0]?.n ?? 0), process.env.SUPER_ADMIN_EMAILS);
}

export async function signUpStatus(): Promise<{ open: boolean }> {
  // The form shows only on a fresh install that has at least one allowed email.
  if (parseSuperAdminEmails(process.env.SUPER_ADMIN_EMAILS).size === 0) return { open: false };
  const sql = await getSql();
  const rows = await sql<{ n: number }>`select count(*)::int as n from "user"`;
  return { open: Number(rows[0]?.n ?? 0) === 0 };
}
