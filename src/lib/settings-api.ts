/**
 * Pengaturan (super admin only). EVERY function starts with requireSuperAdmin:
 * anyone else gets 403, whatever the UI shows. Every change writes audit_log.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { signedIn } from "@/lib/app-auth";
import { getSql, withTransaction, type Sql } from "@/lib/db";
import { freezeLoadingBranding } from "@/lib/loading-brand-store";
import { siteKode } from "@/lib/schemas";
import {
  AUDIT_RETENTION_DAYS,
  IMAGE_MIME,
  accentIssue,
  deleteSiteIssue,
  deleteUserIssue,
  leavesNoSuperAdmin,
  sniffImage,
  tempPassword,
  type GlobalRole,
  type SiteRole,
} from "@/lib/site-rules";

const fail = (message: string) => ({ ok: false as const, message });

async function superAdmin(userId: string) {
  const { requireSuperAdmin } = await import("@/lib/access.server");
  return requireSuperAdmin(userId);
}

async function auditLog(
  sql: Sql,
  viewer: { id: string; email: string },
  aksi: string,
  entitas: string,
  entitasId: string | number | null,
  ringkasan: string,
  siteId: number | null = null,
  before?: unknown,
  after?: unknown,
) {
  const { audit } = await import("@/lib/access.server");
  await audit(sql, { viewer, siteId, aksi, entitas, entitasId, ringkasan, before, after });
}

class Reject extends Error {}

/* ---------------------------------------------------------------- overview */

export type CustomChatBadge = { id: number; label: string; tone: "steel" | "blue" | "green" | "amber" | "purple" };

export type SettingsUser = {
  id: string;
  name: string;
  username: string | null;
  image: string | null;
  email: string;
  globalRole: GlobalRole;
  aktif: boolean;
  mustChangePassword: boolean;
  hasPassword: boolean;
  sessions: number;
  createdAt: string;
  grants: Array<{ site: string; role: SiteRole }>;
  badgeIds: number[];
};

export const getSettings = createServerFn({ method: "GET" })
  .middleware([signedIn])
  .handler(async ({ context }) => {
    const { setResponseHeader } = await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control", "private, no-store");
    const me = await superAdmin(context.userId);
    const sql = await getSql();
    const { allSites } = await import("@/lib/access.server");
    const { readBranding } = await import("@/lib/session-api");
    const sites = await allSites(sql);
    const users = await sql<{
      id: string;
      name: string;
      username: string | null;
      image: string | null;
      email: string;
      global_role: GlobalRole;
      aktif: boolean;
      must_change_password: boolean;
      has_password: boolean;
      sessions: number;
      created_at: string;
    }>`
      select u.id, u.name, u.username, u.image, u.email, u.global_role, u.aktif, u.must_change_password,
        exists (select 1 from account a where a."userId" = u.id and a."providerId" = 'credential') as has_password,
        (select count(*)::int from session s where s."userId" = u.id and s."expiresAt" > now()) as sessions,
        u."createdAt"::text as created_at
      from "user" u order by lower(u.name), u.email`;
    const grants = await sql<{ user_id: string; kode: string; role: SiteRole }>`
      select g.user_id, s.kode, g.role from user_sites g join sites s on s.id = g.site_id`;
    const counts = await sql<{ site_id: number; units: number; events: number; users: number; replacements:number; hmUpdates:number }>`
      select s.id as site_id,
        (select count(*)::int from units u where u.site_id = s.id) as units,
        (select count(*)::int from events e where e.site_id = s.id) as events,
        (select count(*)::int from events e where e.site_id = s.id and e.jenis='GANTI KOMPONEN') as replacements,
        (select count(*)::int from events e where e.site_id = s.id and e.jenis='UPDATE HM') as "hmUpdates",
        (select count(*)::int from user_sites g where g.site_id = s.id) as users
      from sites s`;
    const badgeList = await sql<CustomChatBadge>`select id, label, tone from chat_custom_badges order by lower(label), id`;
    const assigned = await sql<{ user_id: string; badge_id: number }>`select user_id, badge_id from chat_user_badges`;
    const byUser = new Map<string, Array<{ site: string; role: SiteRole }>>();
    for (const g of grants)
      byUser.set(g.user_id, [...(byUser.get(g.user_id) ?? []), { site: g.kode, role: g.role }]);
    return {
      maintenanceNote: (await sql<{value:string}>`select value from app_settings where key='maintenance.note'`)[0]?.value??"",
      maintenance: (await sql<{value:string}>`select value from app_settings where key='maintenance.enabled'`)[0]?.value==="true",
      sessionSecurity: (await sql<{enabled:boolean;admin_minutes:number;viewer_minutes:number;warning_minutes:number}>`select enabled,admin_minutes,viewer_minutes,warning_minutes from session_security where id=1`)[0],
      me: me.id,
      customBadges: badgeList.map((b) => ({ ...b, id: Number(b.id) })),
      branding: await readBranding(true),
      sites: sites.map((s) => {
        const c = counts.find((x) => Number(x.site_id) === s.id);
        return {
          ...s,
          units: Number(c?.units ?? 0),
          events: Number(c?.events ?? 0),
          replacements:Number(c?.replacements??0),
          hmUpdates:Number(c?.hmUpdates??0),
          users: Number(c?.users ?? 0),
        };
      }),
      users: users.map((u): SettingsUser => ({
        id: u.id,
        name: u.name,
        username: u.username,
        image: u.image,
        email: u.email,
        globalRole: u.global_role ?? null,
        aktif: Boolean(u.aktif),
        mustChangePassword: Boolean(u.must_change_password),
        hasPassword: Boolean(u.has_password),
        sessions: Number(u.sessions),
        createdAt: String(u.created_at).slice(0, 10),
        grants: byUser.get(u.id) ?? [],
        badgeIds: assigned.filter((row) => row.user_id === u.id).map((row) => Number(row.badge_id)),
      })),
    };
  });

/* ---------------------------------------------------------------- branding */

const brandingSchema = z.object({
  name: z.string().trim().min(1).max(40),
  shortName: z.string().trim().min(1).max(12).optional(),
  subtitle: z.string().trim().min(1).max(100),
  accent: z.string().trim().max(7),
  footer: z.string().trim().max(200),
});

export const saveBranding = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(brandingSchema)
  .handler(async ({ data, context }) => {
    const me = await superAdmin(context.userId);
    if (data.accent) {
      const issue = accentIssue(data.accent);
      if (issue) return fail(issue);
    }
    await withTransaction(async (tx) => {
      const before = await tx<{
        key: string;
        value: string;
      }>`select key, value from app_settings where key like 'brand.%'`;
      await freezeLoadingBranding(tx,new Map(before.map(b=>[b.key,b.value])));
      const pairs: Array<[string, string]> = [
        ["brand.name", data.name],
        ...(data.shortName!==undefined?[["brand.short_name",data.shortName] as [string,string]]:[]),
        ["brand.subtitle", data.subtitle],
        ["brand.accent", data.accent.toLowerCase()],
        ["brand.footer", data.footer],
      ];
      for (const [key, value] of pairs) {
        await tx`insert into app_settings (key, value) values (${key}, ${value}) on conflict (key) do update set value = excluded.value`;
      }
      await auditLog(
        tx,
        me,
        "ubah",
        "branding",
        null,
        "Ubah tampilan website",
        null,
        Object.fromEntries(before.map((b) => [b.key, b.value])),
        Object.fromEntries(pairs),
      );
    });
    return { ok: true as const };
  });

export const saveLoadingBranding = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.object({title:z.string().trim().min(1).max(40),subtitle:z.string().trim().max(100)}))
  .handler(async({data,context})=>{
    const me=await superAdmin(context.userId);
    await withTransaction(async tx=>{
      const before=await tx<{key:string;value:string}>`select key,value from app_settings where key in ('brand.loading_title','brand.loading_subtitle')`;
      const pairs=[["brand.loading_title",data.title],["brand.loading_subtitle",data.subtitle]] as const;
      for(const [key,value] of pairs)await tx`insert into app_settings(key,value) values(${key},${value}) on conflict(key) do update set value=excluded.value`;
      await auditLog(tx,me,"ubah","branding",null,"Ubah loading screen",null,Object.fromEntries(before.map(b=>[b.key,b.value])),Object.fromEntries(pairs));
    });
    return {ok:true as const};
  });
export const saveIconName = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.object({shortName:z.string().trim().min(1).max(12)}))
  .handler(async({data,context})=>{
    const me=await superAdmin(context.userId);
    await withTransaction(async tx=>{
      const before=await tx<{key:string;value:string}>`select key,value from app_settings where key like 'brand.%'`;
      const map=new Map(before.map(b=>[b.key,b.value]));
      await freezeLoadingBranding(tx,map);
      await tx`insert into app_settings(key,value) values('brand.short_name',${data.shortName}) on conflict(key) do update set value=excluded.value`;
      await auditLog(tx,me,"ubah","branding",null,"Ubah nama ikon HP",null,{"brand.short_name":map.get("brand.short_name")},{"brand.short_name":data.shortName});
    });
    return {ok:true as const};
  });

const LIMITS = { logo: 256 * 1024, favicon: 64 * 1024 } as const;

export const saveAsset = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(
    z.object({ kind: z.enum(["logo", "favicon"]), dataUrl: z.string().max(400_000).nullable() }),
  )
  .handler(async ({ data, context }) => {
    const me = await superAdmin(context.userId);
    if (data.dataUrl === null) {
      await withTransaction(async (tx) => {
        await tx`delete from app_assets where kind = ${data.kind}`;
        if (data.kind === "logo") await tx`delete from app_settings where key = 'logo'`;
        await auditLog(tx, me, "hapus", data.kind, null, `Hapus ${data.kind}, kembali ke bawaan`);
      });
      return { ok: true as const };
    }
    const m = /^data:[a-z/+.-]+;base64,([a-z0-9+/=]+)$/i.exec(data.dataUrl);
    if (!m) return fail("File tidak terbaca.");
    const bytes = Buffer.from(m[1], "base64");
    const kind = sniffImage(bytes);
    const allowed = data.kind === "logo" ? ["png", "jpeg", "webp"] : ["png", "ico"];
    if (!kind || !allowed.includes(kind))
      return fail(
        data.kind === "logo" ? "Logo harus PNG, JPG, atau WebP." : "Favicon harus PNG atau ICO.",
      );
    if (bytes.length > LIMITS[data.kind])
      return fail(`Ukuran maksimal ${LIMITS[data.kind] / 1024} KB.`);
    const { createHash } = await import("node:crypto");
    const sha = createHash("sha256").update(bytes).digest("hex");
    await withTransaction(async (tx) => {
      await tx`insert into app_assets (kind, mime, bytes, sha256) values (${data.kind}, ${IMAGE_MIME[kind]}, ${bytes}, ${sha})
        on conflict (kind) do update set mime = excluded.mime, bytes = excluded.bytes, sha256 = excluded.sha256, updated_at = now()`;
      await auditLog(
        tx,
        me,
        "ubah",
        data.kind,
        null,
        `Ganti ${data.kind} (${Math.round(bytes.length / 1024)} KB)`,
        null,
        undefined,
        { sha256: sha, bytes: bytes.length },
      );
    });
    return { ok: true as const };
  });

/* ---------------------------------------------------------------- sites */

export const saveSite = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(
    z.object({
      id: z.number().int().positive().nullable(),
      kode: siteKode,
      nama: z.string().trim().min(2).max(60),
      lokasi: z.string().trim().max(80),
      aktif: z.boolean(),
      copyFrom: siteKode.nullable(),
    }),
  )
  .handler(async ({ data, context }) => {
    const me = await superAdmin(context.userId);
    let renamedFrom: string | null = null;
    try {
      await withTransaction(async (tx) => {
        if (data.id == null) {
          const created = await tx<{
            id: number;
          }>`insert into sites (kode, nama, lokasi, aktif) values (${data.kode}, ${data.nama}, ${data.lokasi}, ${data.aktif}) returning id`;
          const id = Number(created[0].id);
          let copied = "";
          if (data.copyFrom) {
            const src = await tx<{
              id: number;
            }>`select id from sites where kode = ${data.copyFrom}`;
            if (!src.length) throw new Reject("Site sumber master tidak ditemukan.");
            const from = Number(src[0].id);
            await tx`insert into components (site_id, nama, spo_hm, brand, status) select ${id}, nama, spo_hm, brand, status from components where site_id = ${from}`;
            await tx`insert into problems (site_id, nama) select ${id}, nama from problems where site_id = ${from}`;
            const {copyWorkCategories}=await import("@/lib/work-category-store");
            await copyWorkCategories(tx,from,id);
            await tx`insert into categories (site_id, nama, avg_hm_hari, sort_order) select ${id}, nama, avg_hm_hari, sort_order from categories where site_id = ${from}`;
            copied = `, master disalin dari ${data.copyFrom}`;
          }
          await auditLog(
            tx,
            me,
            "tambah",
            "site",
            data.kode,
            `Tambah site ${data.nama}${copied}`,
            id,
            undefined,
            data,
          );
          return;
        }
        const { updateSiteRow } = await import("@/lib/site-admin");
        const res = await updateSiteRow(tx, data.id, {
          kode: data.kode,
          nama: data.nama,
          lokasi: data.lokasi,
          aktif: data.aktif,
        });
        if (!res.ok) throw new Reject(res.message);
        const before = res.before;
        const renamed = before.kode !== data.kode ? ` (kode ${before.kode} → ${data.kode})` : "";
        const aksi = data.aktif === before.aktif ? "ubah" : data.aktif ? "aktifkan" : "nonaktifkan";
        await auditLog(
          tx,
          me,
          aksi,
          "site",
          data.kode,
          `${aksi === "nonaktifkan" ? "Nonaktifkan" : aksi === "aktifkan" ? "Aktifkan" : "Ubah"} site ${data.nama}${renamed}`,
          data.id,
          before,
          data,
        );
        if (renamed) renamedFrom = before.kode;
      });
      if (renamedFrom) {
        // The caller's remembered site follows the rename (others fall back in getAppContext).
        const { getCookie, setCookie } = await import("@tanstack/react-start/server");
        const { SITE_COOKIE } = await import("@/lib/session-api");
        try {
          if (getCookie(SITE_COOKIE) === renamedFrom)
            setCookie(SITE_COOKIE, data.kode, {
              httpOnly: true,
              sameSite: "lax",
              secure: true,
              path: "/",
              maxAge: 60 * 60 * 24 * 365,
            });
        } catch {
          // Outside a request: nothing to update.
        }
      }
      return { ok: true as const };
    } catch (err) {
      if (err instanceof Reject) return fail(err.message);
      if ((err as { code?: string }).code === "23505")
        return fail(`Kode site "${data.kode}" sudah dipakai site lain.`);
      throw err;
    }
  });

/**
 * Hapus site INCLUDING all its data (super admin only). The caller must type the
 * site's kode; the server re-checks it. The last remaining site cannot go.
 * One transaction; audit_log history is kept and gets one 'hapus' entry with counts.
 */
export const deleteSite = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.object({ id: z.number().int().positive(), konfirmasiKode: z.string().max(40) }))
  .handler(async ({ data, context }) => {
    const me = await superAdmin(context.userId);
    const { purgeSite, unknownSiteTables } = await import("@/lib/site-admin");
    try {
      const result = await withTransaction(async (tx) => {
        // Lock every site row: two concurrent deletes cannot both pass the "last site" check.
        const all = await tx<{
          id: number;
          kode: string;
          nama: string;
          lokasi: string;
          aktif: boolean;
        }>`
          select id, kode, nama, lokasi, aktif from sites order by id for update`;
        const site = all.find((s) => Number(s.id) === data.id) ?? null;
        const issue = deleteSiteIssue(site, data.konfirmasiKode, all.length);
        if (issue || !site) throw new Reject(issue ?? "Site tidak ditemukan.");
        const unknown = await unknownSiteTables(tx);
        if (unknown.length)
          throw new Reject(`Hapus dibatalkan: tabel ${unknown.join(", ")} belum dikenali.`);
        const counts = await purgeSite(tx, data.id);
        await auditLog(
          tx,
          me,
          "hapus",
          "site",
          site.kode,
          `Hapus site ${site.nama} beserta datanya (${counts.units} unit, ${counts.events} riwayat, ${counts.components} komponen, ${counts.problems} jenis pekerjaan, ${counts.categories} kategori, ${counts.user_sites} akses user)`,
          null,
          {
            id: Number(site.id),
            kode: site.kode,
            nama: site.nama,
            lokasi: site.lokasi,
            aktif: Boolean(site.aktif),
          },
          { deleted: counts },
        );
        return { nama: site.nama, counts };
      });
      return { ok: true as const, ...result };
    } catch (err) {
      if (err instanceof Reject) return fail(err.message);
      throw err;
    }
  });

/* ---------------------------------------------------------------- users */

const grantsSchema = z
  .array(z.object({ site: siteKode, role: z.enum(["admin", "viewer"]) }))
  .max(200);
const globalRoleSchema = z.enum(["superadmin", "viewer_all"]).nullable();
const usernameSchema = z.string().trim().toLowerCase().regex(/^[a-z][a-z0-9_]{2,29}$/, "Username 3–30 karakter, mulai huruf; hanya huruf kecil, angka, dan underscore.");
const badgeIdsSchema = z.array(z.number().int().positive()).max(2).refine((ids) => new Set(ids).size === ids.length, "Label chat tidak boleh duplikat.");
const badgeToneSchema = z.enum(["steel", "blue", "green", "amber", "purple"]);

async function writeUserBadges(tx: Sql, userId: string, badgeIds: number[]) {
  const valid = await tx<{ id: number }>`select id from chat_custom_badges`;
  if (badgeIds.some((id) => !valid.some((badge) => Number(badge.id) === id))) throw new Reject("Ada label chat yang tidak tersedia.");
  await tx`delete from chat_user_badges where user_id = ${userId}`;
  for (const id of badgeIds) await tx`insert into chat_user_badges(user_id, badge_id) values (${userId}, ${id})`;
}

/** Custom badges are visual-only; they never modify permissions or roles. */
export const createChatBadge = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.object({ label: z.string().trim().min(1).max(20), tone: badgeToneSchema }))
  .handler(async ({ data, context }) => {
    const me = await superAdmin(context.userId);
    try {
      await withTransaction(async (tx) => {
        const duplicate = await tx`select id from chat_custom_badges where lower(label) = lower(${data.label}) limit 1`;
        if (duplicate.length) throw new Reject("Nama label chat sudah digunakan.");
        const badge = await tx<{ id: number }>`insert into chat_custom_badges(label, tone) values (${data.label}, ${data.tone}) returning id`;
        await auditLog(tx, me, "tambah", "chat_badge", Number(badge[0].id), `Buat label chat ${data.label}`, null, undefined, data);
      });
      return { ok: true as const };
    } catch (error) { if (error instanceof Reject) return fail(error.message); throw error; }
  });

export const deleteChatBadge = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.object({ id: z.number().int().positive() }))
  .handler(async ({ data, context }) => {
    const me = await superAdmin(context.userId);
    return withTransaction(async (tx) => {
      const badges = await tx<{ label: string }>`select label from chat_custom_badges where id = ${data.id}`;
      if (!badges.length) return fail("Label chat sudah tidak tersedia.");
      await tx`delete from chat_custom_badges where id = ${data.id}`;
      await auditLog(tx, me, "hapus", "chat_badge", data.id, `Hapus label chat ${badges[0].label}`, null, { label: badges[0].label });
      return { ok: true as const };
    });
  });

async function activeSuperAdmins(tx: Sql): Promise<string[]> {
  // Serialize every change that can demote/deactivate a super admin.
  await tx`select pg_advisory_xact_lock(4207312)`;
  const rows = await tx<{
    id: string;
  }>`select id from "user" where global_role = 'superadmin' and aktif`;
  return rows.map((r) => r.id);
}

async function writeGrants(
  tx: Sql,
  userId: string,
  grants: z.infer<typeof grantsSchema>,
  by: string,
) {
  await tx`delete from user_sites where user_id = ${userId}`;
  for (const g of grants) {
    const site = await tx<{ id: number }>`select id from sites where kode = ${g.site}`;
    if (!site.length) throw new Reject(`Site ${g.site} tidak ditemukan.`);
    await tx`insert into user_sites (user_id, site_id, role, granted_by) values (${userId}, ${Number(site[0].id)}, ${g.role}, ${by})`;
  }
}

async function revokeAllSessions(tx: Sql, userId: string) {
  await tx`delete from session where "userId" = ${userId}`;
}

export const createUser = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(
    z.object({
      name: z.string().trim().min(1).max(80),
      username: usernameSchema,
      email: z.string().trim().toLowerCase().email().max(120),
      globalRole: globalRoleSchema,
      grants: grantsSchema,
      badgeIds: badgeIdsSchema,
    }),
  )
  .handler(async ({ data, context }) => {
    const me = await superAdmin(context.userId);
    const sql = await getSql();
    const exists = await sql`select 1 from "user" where lower(email) = ${data.email}`;
    if (exists.length) return fail("Email itu sudah terdaftar.");
    if ((await sql`select id from "user" where lower(username) = ${data.username} limit 1`).length) return fail("Username sudah digunakan.");
    const { auth } = await import("@/lib/auth/server");
    const { allowUserCreate } = await import("@/lib/auth/account-gate.server");
    const { randomBytes } = await import("node:crypto");
    const ctx = await auth.$context;
    const password = tempPassword((n) => randomBytes(n));
    const user = await allowUserCreate(() =>
      ctx.internalAdapter.createUser(
        { email: data.email, name: data.name, emailVerified: false },
        { method: "admin" },
      ),
    );
    if (!user) return fail("Akun tidak bisa dibuat.");
    try {
      await ctx.internalAdapter.linkAccount({
        userId: user.id,
        providerId: "credential",
        accountId: user.id,
        password: await ctx.password.hash(password),
      });
      await withTransaction(async (tx) => {
        await tx`update "user" set username = ${data.username}, global_role = ${data.globalRole}, aktif = true, must_change_password = true where id = ${user.id}`;
        await writeGrants(tx, user.id, data.globalRole ? [] : data.grants, me.id);
        await writeUserBadges(tx, user.id, data.badgeIds);
        await auditLog(
          tx,
          me,
          "tambah",
          "user",
          user.id,
          `Tambah user ${data.email}`,
          null,
          undefined,
          {
            name: data.name,
            email: data.email,
            globalRole: data.globalRole,
            grants: data.grants,
            password: "sementara",
          },
        );
      });
    } catch (err) {
      await sql`delete from "user" where id = ${user.id}`;
      if (err instanceof Reject) return fail(err.message);
      throw err;
    }
    // Shown ONCE in the dialog; never stored in plain text or logged.
    const { notifyPasswordChanged } = await import("@/lib/email.server");
    await notifyPasswordChanged(user.id, "created");
    return { ok: true as const, tempPassword: password };
  });

export const updateUser = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(
    z.object({
      id: z.string().min(1).max(64),
      name: z.string().trim().min(1).max(80),
      username: usernameSchema,
      globalRole: globalRoleSchema,
      aktif: z.boolean(),
      grants: grantsSchema,
      badgeIds: badgeIdsSchema,
    }),
  )
  .handler(async ({ data, context }) => {
    const me = await superAdmin(context.userId);
    try {
      await withTransaction(async (tx) => {
        const supers = await activeSuperAdmins(tx);
        if ((await tx`select id from "user" where lower(username) = ${data.username} and id <> ${data.id} limit 1`).length) throw new Reject("Username sudah digunakan.");
        const before = await tx<{
          name: string;
          email: string;
          global_role: GlobalRole;
          aktif: boolean;
        }>`select name, email, global_role, aktif from "user" where id = ${data.id}`;
        if (!before.length) throw new Reject("User tidak ditemukan.");
        if (
          leavesNoSuperAdmin(supers, data.id, { globalRole: data.globalRole, aktif: data.aktif })
        ) {
          throw new Reject(
            "Harus tersisa minimal satu super admin aktif. Jadikan user lain super admin dulu.",
          );
        }
        const oldGrants = await tx<{
          kode: string;
          role: string;
        }>`select s.kode, g.role from user_sites g join sites s on s.id = g.site_id where g.user_id = ${data.id}`;
        await tx`update "user" set name = ${data.name}, username = ${data.username}, global_role = ${data.globalRole}, aktif = ${data.aktif}, "updatedAt" = now() where id = ${data.id}`;
        await writeGrants(tx, data.id, data.globalRole ? [] : data.grants, me.id);
        await writeUserBadges(tx, data.id, data.badgeIds);
        if (!data.aktif) await revokeAllSessions(tx, data.id);
        const b = before[0];
        const aksi =
          b.aktif && !data.aktif
            ? "nonaktifkan"
            : !b.aktif && data.aktif
              ? "aktifkan"
              : "ubah_akses";
        await auditLog(
          tx,
          me,
          aksi,
          "user",
          data.id,
          `${aksi === "ubah_akses" ? "Ubah akses" : aksi === "aktifkan" ? "Aktifkan" : "Nonaktifkan"} ${b.email}`,
          null,
          { name: b.name, globalRole: b.global_role, aktif: b.aktif, grants: oldGrants },
          {
            name: data.name,
            globalRole: data.globalRole,
            aktif: data.aktif,
            grants: data.globalRole ? [] : data.grants,
            badgeIds: data.badgeIds,
          },
        );
      });
      return { ok: true as const };
    } catch (err) {
      if (err instanceof Reject) return fail(err.message);
      throw err;
    }
  });

/** Change a user's email and unlink non-password identities. Signs out everywhere. */
export const changeUserEmail = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(
    z.object({
      id: z.string().min(1).max(64),
      email: z.string().trim().toLowerCase().email().max(120),
    }),
  )
  .handler(async ({ data, context }) => {
    const me = await superAdmin(context.userId);
    const { changeUserEmail: change } = await import("@/lib/user-admin");
    try {
      const res = await withTransaction(async (tx) => {
        const r = await change(tx, data.id, data.email);
        if (!r.ok) throw new Reject(r.message);
        const unlinked = r.otherAccountsUnlinked.length
          ? `, tautan identitas eksternal dilepas (${[...new Set(r.otherAccountsUnlinked)].join("/")})`
          : "";
        await auditLog(
          tx,
          me,
          "ubah_email",
          "user",
          data.id,
          `Ubah email ${r.before} → ${data.email} (semua sesi keluar${unlinked})`,
          null,
          { email: r.before },
          { email: data.email, otherAccountsUnlinked: r.otherAccountsUnlinked },
        );
        return r;
      });
      return { ok: true as const, email: data.email, otherAccountsUnlinked: res.otherAccountsUnlinked.length };
    } catch (err) {
      if (err instanceof Reject) return fail(err.message);
      if ((err as { code?: string }).code === "23505")
        return fail(`Email ${data.email} sudah dipakai user lain.`);
      throw err;
    }
  });

/**
 * Hapus user: type the email to confirm; never yourself, never the last active
 * super admin. One transaction. Their history stays (audit_log keeps user_email).
 */
export const deleteUser = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.object({ id: z.string().min(1).max(64), konfirmasiEmail: z.string().max(160) }))
  .handler(async ({ data, context }) => {
    const me = await superAdmin(context.userId);
    const { purgeUser } = await import("@/lib/user-admin");
    try {
      const res = await withTransaction(async (tx) => {
        const supers = await activeSuperAdmins(tx);
        const rows = await tx<{
          id: string;
          name: string;
          email: string;
          global_role: GlobalRole;
          aktif: boolean;
        }>`select id, name, email, global_role, aktif from "user" where id = ${data.id} for update`;
        const target = rows[0] ?? null;
        const issue = deleteUserIssue({
          me: me.id,
          target,
          konfirmasiEmail: data.konfirmasiEmail,
          activeSuperAdmins: supers,
        });
        if (issue || !target) throw new Reject(issue ?? "User tidak ditemukan.");
        const grants = await tx<{
          kode: string;
          role: string;
        }>`select s.kode, g.role from user_sites g join sites s on s.id = g.site_id where g.user_id = ${data.id}`;
        const counts = await purgeUser(tx, data.id);
        await auditLog(
          tx,
          me,
          "hapus",
          "user",
          data.id,
          `Hapus user ${target.name} <${target.email}> (${counts.sessions} sesi, ${counts.accounts} akun login, ${counts.user_sites} akses site)`,
          null,
          {
            name: target.name,
            email: target.email,
            globalRole: target.global_role,
            aktif: Boolean(target.aktif),
            grants,
          },
          { deleted: counts },
        );
        return { email: target.email };
      });
      return { ok: true as const, ...res };
    } catch (err) {
      if (err instanceof Reject) return fail(err.message);
      throw err;
    }
  });

export const resetUserPassword = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.object({ id: z.string().min(1).max(64), via: z.enum(["temp", "email"]) }))
  .handler(async ({ data, context }) => {
    const me = await superAdmin(context.userId);
    const sql = await getSql();
    const rows = await sql<{ email: string }>`select email from "user" where id = ${data.id}`;
    if (!rows.length) return fail("User tidak ditemukan.");
    const { auth } = await import("@/lib/auth/server");
    if (data.via === "email") {
      const { emailConfigured } = await import("@/lib/email.server");
      if (!emailConfigured()) return fail("Email belum diatur. Pakai kata sandi sementara.");
      const { getRequest } = await import("@tanstack/react-start/server");
      const origin = new URL(getRequest().url).origin;
      await auth.api.requestPasswordReset({
        body: { email: rows[0].email, redirectTo: `${origin}/reset-password` },
      });
      await auditLog(
        sql,
        me,
        "reset_sandi",
        "user",
        data.id,
        `Kirim link reset ke ${rows[0].email}`,
      );
      return { ok: true as const, tempPassword: null };
    }
    const { randomBytes } = await import("node:crypto");
    const password = tempPassword((n) => randomBytes(n));
    const ctx = await auth.$context;
    const hash = await ctx.password.hash(password);
    const accounts = await ctx.internalAdapter.findAccounts(data.id);
    if (accounts.some((a) => a.providerId === "credential"))
      await ctx.internalAdapter.updatePassword(data.id, hash);
    else
      await ctx.internalAdapter.linkAccount({
        userId: data.id,
        providerId: "credential",
        accountId: data.id,
        password: hash,
      });
    await withTransaction(async (tx) => {
      await tx`update "user" set must_change_password = true where id = ${data.id}`;
      await revokeAllSessions(tx, data.id);
      await auditLog(
        tx,
        me,
        "reset_sandi",
        "user",
        data.id,
        `Reset kata sandi ${rows[0].email} (sementara, wajib ganti)`,
      );
    });
    const { notifyPasswordChanged } = await import("@/lib/email.server");
    await notifyPasswordChanged(data.id, "admin");
    return { ok: true as const, tempPassword: password };
  });

export const revokeUserSessions = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.object({ id: z.string().min(1).max(64) }))
  .handler(async ({ data, context }) => {
    const me = await superAdmin(context.userId);
    await withTransaction(async (tx) => {
      const rows = await tx<{ email: string }>`select email from "user" where id = ${data.id}`;
      if (!rows.length) throw new Reject("User tidak ditemukan.");
      const n = await tx`delete from session where "userId" = ${data.id} returning id`;
      await auditLog(
        tx,
        me,
        "paksa_logout",
        "user",
        data.id,
        `Paksa logout ${rows[0].email} (${n.length} sesi)`,
      );
    }).catch((err) => {
      if (err instanceof Reject) return;
      throw err;
    });
    return { ok: true as const };
  });

/* ---------------------------------------------------------------- audit */

export const listAudit = createServerFn({ method: "GET" })
  .middleware([signedIn])
  .validator(
    z.object({
      user: z.string().max(64).optional(),
      site: siteKode.optional(),
      aksi: z.string().max(30).optional(),
      from: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
      to: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
      before: z.number().int().positive().optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    await superAdmin(context.userId);
    const sql = await getSql();
    await sql`delete from audit_log where at < now() - make_interval(days => ${AUDIT_RETENTION_DAYS}::int)`;
    const rows = await sql<{
      id: number;
      at: string;
      user_email: string | null;
      site: string | null;
      aksi: string;
      entitas: string;
      entitas_id: string | null;
      ringkasan: string;
      before: unknown;
      after: unknown;
    }>`
      select l.id, to_char(l.at at time zone 'Asia/Makassar', 'YYYY-MM-DD HH24:MI') as at, l.user_email, s.nama as site, l.aksi, l.entitas, l.entitas_id, l.ringkasan, l.before, l.after
      from audit_log l left join sites s on s.id = l.site_id
      where (${data.user ?? null}::text is null or l.user_id = ${data.user ?? null})
        and (${data.site ?? null}::text is null or s.kode = ${data.site ?? null})
        and (${data.aksi ?? null}::text is null or l.aksi = ${data.aksi ?? null})
        and (${data.from ?? null}::date is null or (l.at at time zone 'Asia/Makassar')::date >= ${data.from ?? null}::date)
        and (${data.to ?? null}::date is null or (l.at at time zone 'Asia/Makassar')::date <= ${data.to ?? null}::date)
        and (${data.before ?? null}::bigint is null or l.id < ${data.before ?? null})
      order by l.id desc limit 50`;
    return {
      rows: rows.map((r) => ({
        ...r,
        id: Number(r.id),
        before: r.before == null ? null : JSON.stringify(r.before, null, 1),
        after: r.after == null ? null : JSON.stringify(r.after, null, 1),
      })),
      retentionDays: AUDIT_RETENTION_DAYS,
    };
  });

/* ---------------------------------------------------------------- email preview */

/** The reset-password email exactly as it would be sent, with the current branding (sample link). */
export const previewResetEmail = createServerFn({ method: "GET" })
  .middleware([signedIn])
  .handler(async ({ context }) => {
    await superAdmin(context.userId);
    const { readBranding } = await import("@/lib/session-api");
    const { resetEmail } = await import("@/lib/email.server");
    const { getRequest } = await import("@tanstack/react-start/server");
    const origin = new URL(getRequest().url).origin;
    const mail = resetEmail(await readBranding(), `${origin}/reset-password?token=CONTOH`);
    return { subject: mail.subject, html: mail.html };
  });

export const saveSessionSecurity = createServerFn({method:"POST"}).middleware([signedIn]).validator(z.object({enabled:z.boolean(),admin_minutes:z.number().int().min(15).max(120),viewer_minutes:z.number().int().min(30).max(120),warning_minutes:z.number().int().min(1).max(5)})).handler(async ({data,context})=>{
 const me=await superAdmin(context.userId);
 await withTransaction(async tx=>{
 const before=await tx`select enabled,admin_minutes,viewer_minutes,warning_minutes from session_security where id=1 for update`;
 await tx`update session_security set enabled=${data.enabled},admin_minutes=${data.admin_minutes},viewer_minutes=${data.viewer_minutes},warning_minutes=${data.warning_minutes} where id=1`;
 await auditLog(tx,me,"ubah","keamanan_sesi",null,"Ubah kebijakan keamanan sesi",null,before[0],data);
 });return {ok:true as const};
});

export const saveMaintenance = createServerFn({method:"POST"}).middleware([signedIn]).validator(z.object({enabled:z.boolean(),note:z.string().trim().max(500)})).handler(async({data,context})=>{
 const me=await superAdmin(context.userId);
 await withTransaction(async tx=>{
  await tx`select pg_advisory_xact_lock(4207313)`;
  const before=(await tx<{value:string}>`select value from app_settings where key='maintenance.enabled'`)[0]?.value==="true";
  await tx`insert into app_settings(key,value) values ('maintenance.enabled',${String(data.enabled)}) on conflict(key) do update set value=excluded.value`;
  await tx`insert into app_settings(key,value) values ('maintenance.note',${data.enabled?data.note:""}) on conflict(key) do update set value=excluded.value`;
  await auditLog(tx,me,data.enabled?"aktifkan":"nonaktifkan","maintenance",null,data.enabled?"Aktifkan mode pemeliharaan":"Nonaktifkan mode pemeliharaan",null,{enabled:before},{enabled:data.enabled,note:data.enabled?data.note:""});
 });
 return {ok:true as const};
});
