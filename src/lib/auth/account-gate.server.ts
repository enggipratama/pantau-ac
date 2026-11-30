/**
 * Who may get a NEW account row, and who may get a session (server-only).
 *
 * - New users: only (a) inside `allowUserCreate()` — a super admin creating a
 *   user from Pengaturan — or (b) the very first account of a fresh install,
 *   only for an email in SUPER_ADMIN_EMAILS (none when unset),
 *   which becomes super admin. A platform-gate identity whose email is not
 *   already a user therefore fails here ("unregistered emails rejected"); a
 *   matching email links to the existing user through Better Auth account linking.
 * - Sessions: refused for deactivated users.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { APIError } from "better-auth/api";
import { getSql } from "@/lib/db";
import { firstAccountAllowed } from "@/lib/site-rules";

const createScope = new AsyncLocalStorage<boolean>();

export function allowUserCreate<T>(fn: () => Promise<T>): Promise<T> {
  return createScope.run(true, fn);
}

async function userCount(): Promise<number> {
  const sql = await getSql();
  const rows = await sql<{ n: number }>`select count(*)::int as n from "user"`;
  return Number(rows[0]?.n ?? 0);
}

export const accountDatabaseHooks = {
  user: {
    create: {
      before: async (user: Record<string, unknown>) => {
        if (createScope.getStore() === true) return { data: user };
        // Fresh install: only an email in SUPER_ADMIN_EMAILS (fail closed when unset).
        if (firstAccountAllowed(String(user.email ?? ""), await userCount(), process.env.SUPER_ADMIN_EMAILS)) return { data: user };
        throw new APIError("FORBIDDEN", {
          code: "SIGN_UP_CLOSED",
          message: "Email ini belum terdaftar. Minta super admin menambahkan akun Anda.",
        });
      },
      after: async (user: { id: string }) => {
        // Fresh install: the first account is the super admin.
        const sql = await getSql();
        await sql`update "user" set global_role = 'superadmin'
          where id = ${user.id} and not exists (select 1 from "user" where global_role = 'superadmin')
            and (select count(*) from "user") = 1`;
      },
    },
  },
  session: {
    create: {
      before: async (session: Record<string, unknown>) => {
        const sql = await getSql();
        const rows = await sql<{ aktif: boolean }>`select aktif from "user" where id = ${String(session.userId)}`;
        if (rows.length && rows[0].aktif === false) {
          throw new APIError("FORBIDDEN", { code: "ACCOUNT_DISABLED", message: "Akun ini dinonaktifkan." });
        }
        const limits=await sql<{value:string}>`select value from app_settings where key='session.device_limits'`;
        const policy=limits[0]?JSON.parse(limits[0].value):{superadmin:3,admin:2,viewer_all:2,viewer:1};
        const counts=await sql<{role:string;n:number}>`select case when u.global_role='superadmin' then 'superadmin' when u.global_role='viewer_all' then 'viewer_all' when exists(select 1 from user_sites us where us.user_id=u.id and us.role='admin') then 'admin' else 'viewer' end as role,
        (select count(*)::int from "session" s cross join session_security p where s."userId"=u.id and s."expiresAt">now() and s."createdAt"+interval '24 hours'>now() and (not p.enabled or s.last_interaction_at+(case when u.global_role='superadmin' or exists(select 1 from user_sites us where us.user_id=u.id and us.role='admin') then p.admin_minutes else p.viewer_minutes end)*interval '1 minute'>now())) as n from "user" u where u.id=${String(session.userId)}`;
        const row=counts[0];
        if(row && Number(row.n)>=Number(policy[row.role]))throw new APIError("FORBIDDEN",{code:"DEVICE_LIMIT",message:"Batas sesi login tercapai. Keluar dari perangkat lain atau hubungi Superadmin."});
        return { data: session };
      },
    },
  },
};
