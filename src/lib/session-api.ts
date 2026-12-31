import { activeUnitInstalledParts,isFuturePartForecast } from "@/lib/operational-parts";
import { countStatus } from "@/lib/insights";
import { addMonthsISO,monthKey } from "@/lib/engine";
/**
 * The signed-in caller's context: account, sites they may open, active site,
 * branding, own password change, and the cross-site comparison.
 */
import { createServerFn, createServerOnlyFn } from "@tanstack/react-start";
import { z } from "zod";
import { optionalUser, signedIn } from "@/lib/app-auth";
import { getSql } from "@/lib/db";
import { resolveLoadingBrand } from "@/lib/loading-brand";
import { siteKode } from "@/lib/schemas";
import type { EffectiveRole, GlobalRole } from "@/lib/site-rules";

export const SITE_COOKIE = "pac_site";

export type Branding = {
  name: string;
  shortName: string;
  subtitle: string;
  loadingTitle:string;
  loadingSubtitle:string;
  accent: string | null;
  footer: string;
  logo: string | null;
  favicon: string | null;
  emailReset: boolean;
};

export const DEFAULT_BRAND = { name: "Pantau AC", shortName: "Pantau AC", subtitle: "Monitoring komponen AC", loadingTitle:"Pantau AC",loadingSubtitle:"Monitoring komponen AC",footer: "" };

let brandingCache: { at: number; value: Branding } | null = null;
export const readBranding = createServerOnlyFn(async (fresh=false): Promise<Branding> => {
  // Hemat transfer Neon: branding jarang berubah, cache 60 detik per instance.
  if (!fresh && brandingCache && Date.now() - brandingCache.at < 60_000) return brandingCache.value;
  const sql = await getSql();
  const rows = await sql<{ key: string; value: string }>`select key, value from app_settings where key like 'brand.%'`;
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const assets = await sql<{ kind: string; sha256: string }>`select kind, sha256 from app_assets`;
  const v = new Map(assets.map((a) => [a.kind, a.sha256.slice(0, 16)]));
  const { emailConfigured } = await import("@/lib/email.server");
  const name=map.get("brand.name")||DEFAULT_BRAND.name;
  const subtitle=map.get("brand.subtitle")??map.get("brand.short_name")??DEFAULT_BRAND.shortName;
  const value: Branding = {
    name,
    shortName: map.get("brand.short_name") || DEFAULT_BRAND.shortName,
    subtitle,
    ...resolveLoadingBrand(map,name,subtitle),
    accent: map.get("brand.accent") || null,
    footer: map.get("brand.footer") ?? DEFAULT_BRAND.footer,
    logo: v.has("logo") ? `/api/brand/logo?v=${v.get("logo")}` : null,
    favicon: v.has("favicon") ? `/api/brand/favicon?v=${v.get("favicon")}` : null,
    emailReset: emailConfigured(),
  };
  brandingCache = { at: Date.now(), value };
  return value;
});

/** Polling ringan mode perawatan: satu query kecil, bukan konteks penuh. */
export const getMaintenanceStatus = createServerFn({ method: "GET" })
  .middleware([optionalUser])
  .handler(async ({ context }) => {
    if (!context.viewerId) return { signedIn: false as const, maintenance: false, maintenanceNote: "" };
    const sql = await getSql();
    const rows = await sql<{key:string;value:string}>`select key,value from app_settings where key in ('maintenance.enabled','maintenance.note')`;
    return { signedIn: true as const, maintenance: rows.find(r=>r.key==="maintenance.enabled")?.value==="true", maintenanceNote: rows.find(r=>r.key==="maintenance.note")?.value??"" };
  });

/** Public: name, colors, logo URLs (the login page needs them too). */
export const getBranding = createServerFn({ method: "GET" }).handler(async () => readBranding(true));

export type AppSite = { kode: string; nama: string; role: EffectiveRole };

export type AppContext =
  | { signedIn: false; reason: "signed_out" | "inactive" }
  | {
      signedIn: true;
      maintenance?: boolean;
      maintenanceNote?: string;
      mustChangePassword: boolean;
      user: { name: string; username: string | null; image: string | null; email: string; globalRole: GlobalRole };
      sites: AppSite[];
      active: AppSite | null;
      canCompare: boolean;
      isSuperAdmin: boolean;
    };

/** Who is signed in and which site is open. Never throws for signed-out callers. */
export const getAppContext = createServerFn({ method: "GET" })
  .middleware([optionalUser])
  .handler(async ({ context }): Promise<AppContext> => {
    const { setResponseHeader } = await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control", "private, no-store");
    if (!context.viewerId) return { signedIn: false, reason: "signed_out" };
    const { loadViewer, sitesFor } = await import("@/lib/access.server");
    const { canCompare } = await import("@/lib/site-rules");
    const sql = await getSql();
    const viewer = await loadViewer(sql, context.viewerId);
    if (!viewer || !viewer.aktif) return { signedIn: false, reason: "inactive" };
    const modeRows = await sql<{key:string;value:string}>`select key,value from app_settings where key in ('maintenance.enabled','maintenance.note')`;
    const maintenance = modeRows.find(r=>r.key==="maintenance.enabled")?.value==="true";
    const maintenanceNote = modeRows.find(r=>r.key==="maintenance.note")?.value??"";
    if(maintenance && viewer.globalRole!=="superadmin") return {signedIn:true,maintenance:true,maintenanceNote,mustChangePassword:false,user:{name:viewer.name,username:null,image:null,email:viewer.email,globalRole:viewer.globalRole},sites:[],active:null,canCompare:false,isSuperAdmin:false};
    const sites = (await sitesFor(viewer)).filter((s) => s.aktif).map((s) => ({ kode: s.kode, nama: s.nama, role: s.role }));
    const { getCookie, deleteCookie } = await import("@tanstack/react-start/server");
    const wanted = getCookie(SITE_COOKIE);
    const remembered = sites.find((s) => s.kode === wanted);
    // The remembered site was deleted (or access removed): forget it, fall back to the first one.
    if (wanted && !remembered) {
      try {
        deleteCookie(SITE_COOKIE, { path: "/" });
      } catch {
        // Headers already sent: the fallback below still applies.
      }
    }
    const active = remembered ?? sites[0] ?? null;
    const profile = await sql<{ username: string | null; image: string | null }>`select username, image from "user" where id = ${viewer.id}`;
    return {
      signedIn: true,
      maintenance,
      maintenanceNote,
      mustChangePassword: viewer.mustChangePassword,
      user: { name: viewer.name, username: profile[0]?.username ?? null, image: profile[0]?.image ?? null, email: viewer.email, globalRole: viewer.globalRole },
      sites,
      active,
      canCompare: canCompare(viewer),
      isSuperAdmin: viewer.globalRole === "superadmin",
    };
  });

/** Remember the picked site (a preference only; every call re-checks access). */
export const setActiveSite = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.object({ site: siteKode }))
  .handler(async ({ data, context }) => {
    const { requireSite } = await import("@/lib/access.server");
    const a = await requireSite(context.userId, data.site, "read");
    const { setCookie } = await import("@tanstack/react-start/server");
    setCookie(SITE_COOKIE, a.site.kode, { httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: 60 * 60 * 24 * 365 });
    return { ok: true as const };
  });

/** Own password change (also clears "wajib ganti kata sandi"). Signs out other devices. */
export const changeOwnPassword = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.object({ current: z.string().min(1).max(128), next: z.string().min(8).max(128) }))
  .handler(async ({ data, context }) => {
    const { requireViewer, audit } = await import("@/lib/access.server");
    const viewer = await requireViewer(context.userId, { allowPasswordChange: true });
    if (data.current === data.next) return { ok: false as const, message: "Kata sandi baru harus berbeda." };
    const { auth } = await import("@/lib/auth/server");
    const { getRequest } = await import("@tanstack/react-start/server");
    try {
      await auth.api.changePassword({
        body: { currentPassword: data.current, newPassword: data.next, revokeOtherSessions: true },
        headers: getRequest().headers,
      });
    } catch (err) {
      const status = (err as { statusCode?: number; status?: number }).statusCode;
      if (status === 429) return { ok: false as const, message: "Terlalu banyak percobaan. Tunggu 1 menit." };
      return { ok: false as const, message: "Kata sandi lama salah." };
    }
    const sql = await getSql();
    await sql`update "user" set must_change_password = false where id = ${viewer.id}`;
    await audit(sql, { viewer, siteId: null, aksi: "ganti_sandi", entitas: "user", entitasId: viewer.id, ringkasan: "Ganti kata sandi sendiri" });
    const { notifyPasswordChanged } = await import("@/lib/email.server");
    await notifyPasswordChanged(viewer.id, "self");
    return { ok: true as const };
  });

export type CompareRow = {
  kode: string;
  nama: string;
  units: number;
  unitAktif: number;
  partAktif: number;
  partDiLuarAktif: number;
  aman: number;
  prepare: number;
  urgent: number;
  overdue: number;
  cekHm: number;
  bulanDepan: number;
};

/** Read-only, every site side by side (super admin and "semua site (lihat saja)"). */
export const getCompare = createServerFn({ method: "GET" })
  .middleware([signedIn])
  .handler(async ({ context }) => {
    const { requireCompare, sitesFor } = await import("@/lib/access.server");
    const viewer = await requireCompare(context.userId);
    const { buildSnapshot } = await import("@/lib/api");
    const sql = await getSql();
    const sites = (await sitesFor(viewer)).filter((s) => s.aktif);
    const rows: CompareRow[] = [];
    for (const site of sites) {
      const snap = await buildSnapshot(sql, site.id);
      const installed=activeUnitInstalledParts(snap.parts,snap.units);
      const status=countStatus(installed);
      const next=monthKey(addMonthsISO(snap.kpis.today,1));
      rows.push({
        kode: site.kode,
        nama: site.nama,
        units: snap.kpis.unitTerdaftar,
        unitAktif:snap.units.filter(u=>u.status==="Aktif").length,
        partAktif:installed.length,
        partDiLuarAktif:snap.parts.filter(p=>p.aktif).length-installed.length,
        aman:status.AMAN,
        prepare:status["PREPARE PART"],
        urgent:status["URGENT PREPARE"],
        overdue:status.OVERDUE,
        cekHm:status["CEK HM"],
        bulanDepan:installed.filter(p=>isFuturePartForecast(p,snap.kpis.today)&&p.tglPlan?.startsWith(next)).length,
      });
    }
    return { rows };
  });
