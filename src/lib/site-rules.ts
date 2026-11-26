/**
 * Pure multi-site access rules (no database), shared by `access.server.ts`,
 * the settings server functions and the tests.
 *
 * Roles:
 * - superadmin (user-level `global_role`): every site, read + write, Pengaturan.
 * - viewer_all (user-level `global_role`): reads EVERY site, including sites
 *   created later, without per-site grants. Never writes, never Pengaturan.
 *   Stored on the user (not as a NULL-site row in user_sites) so "all sites"
 *   cannot be mistaken for a missing site id and needs no backfill per new site.
 * - admin / viewer (per site, `user_sites`): write+read / read on that site.
 * Nobody else sees anything: every page requires login.
 */
export type GlobalRole = "superadmin" | "viewer_all" | null;
export type SiteRole = "admin" | "viewer";
export type EffectiveRole = "superadmin" | "admin" | "viewer" | "viewer_all";

export type Viewer = {
  id: string;
  email: string;
  name: string;
  globalRole: GlobalRole;
  aktif: boolean;
  mustChangePassword: boolean;
};

export type SiteRef = { id: number; kode: string; nama: string; aktif: boolean };

/** The caller's role on one site, or null (no access → 403). */
export function effectiveRole(viewer: Viewer, site: SiteRef, grants: ReadonlyMap<number, SiteRole>): EffectiveRole | null {
  if (!viewer.aktif) return null;
  if (viewer.globalRole === "superadmin") return "superadmin";
  if (!site.aktif) return null;
  if (viewer.globalRole === "viewer_all") return "viewer_all";
  return grants.get(site.id) ?? null;
}

export function canWrite(role: EffectiveRole | null): boolean {
  return role === "superadmin" || role === "admin";
}

export function canRead(role: EffectiveRole | null): boolean {
  return role !== null;
}

/** May open the cross-site comparison / "Semua site" mode (read-only). */
export function canCompare(viewer: Viewer): boolean {
  return viewer.aktif && (viewer.globalRole === "superadmin" || viewer.globalRole === "viewer_all");
}

/** Sites the viewer can pick, in display order. */
export function visibleSites<S extends SiteRef>(viewer: Viewer, sites: readonly S[], grants: ReadonlyMap<number, SiteRole>): S[] {
  return sites.filter((site) => effectiveRole(viewer, site, grants) !== null);
}

/**
 * Last-super-admin guard: a change that would leave zero ACTIVE super admins is
 * refused. `activeSuperAdmins` = ids of active super admins BEFORE the change.
 */
export function leavesNoSuperAdmin(activeSuperAdmins: readonly string[], target: string, after: { globalRole: GlobalRole; aktif: boolean }): boolean {
  if (!activeSuperAdmins.includes(target)) return false;
  if (after.globalRole === "superadmin" && after.aktif) return false;
  return activeSuperAdmins.filter((id) => id !== target).length === 0;
}

export const SITE_KODE = /^[a-z0-9][a-z0-9-]{1,19}$/;

/** WCAG 2.1 relative luminance of #rrggbb. */
export function luminance(hex: string): number {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) throw new Error("bad color");
  const n = parseInt(m[1], 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Brand defaults: the same values as the CSS tokens in src/styles.css (--color-steel, --color-bg, --color-ink). */
export const DEFAULT_ACCENT = "#07515c";
export const PAGE_BG = "#f6f3ee";
export const INK = "#172b3b";

/** Accent must carry white text (buttons, header) and read on the cream page: >= 4.5:1 each. */
export function accentIssue(hex: string, page = PAGE_BG): string | null {
  if (!/^#[0-9a-f]{6}$/i.test(hex.trim())) return "Warna harus format #RRGGBB.";
  const onWhite = contrastRatio(hex, "#ffffff");
  const onPage = contrastRatio(hex, page);
  if (onWhite < 4.5 || onPage < 4.5) {
    return `Kontras kurang: ${onWhite.toFixed(2)}:1 dengan teks putih, ${onPage.toFixed(2)}:1 dengan latar. Minimal 4.5:1. Pilih warna lebih gelap.`;
  }
  return null;
}

export type ImageKind = "png" | "jpeg" | "webp" | "ico";

/** Image type from magic bytes (never trust the declared mime). SVG is refused. */
export function sniffImage(bytes: Uint8Array): ImageKind | null {
  const b = bytes;
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b.length > 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "webp";
  if (b.length > 4 && b[0] === 0 && b[1] === 0 && b[2] === 1 && b[3] === 0) return "ico";
  return null;
}

export const IMAGE_MIME: Record<ImageKind, string> = {
  png: "image/png",
  jpeg: "image/jpeg",
  webp: "image/webp",
  ico: "image/x-icon",
};

/** Temporary password: 16 chars from an unambiguous alphabet, from a CSPRNG. */
export function tempPassword(random: (n: number) => Uint8Array): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const out: string[] = [];
  while (out.length < 16) {
    for (const v of random(32)) {
      if (v < 224 && out.length < 16) out.push(alphabet[v % alphabet.length]);
    }
  }
  return out.join("");
}

export const AUDIT_RETENTION_DAYS = 365;

/**
 * `SUPER_ADMIN_EMAILS` (comma-separated, case-insensitive, trimmed) → set of
 * lower-case emails. Empty/unset → empty set.
 */
export function parseSuperAdminEmails(raw: string | undefined | null): Set<string> {
  return new Set(
    String(raw ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

/**
 * Self-signup (the first account of a fresh install, which becomes super
 * admin): only while no user exists AND the email is in SUPER_ADMIN_EMAILS.
 * Fails closed: an empty/unset list means nobody can self-sign-up.
 */
export function firstAccountAllowed(email: string | undefined | null, userCount: number, raw: string | undefined | null): boolean {
  if (userCount !== 0) return false;
  const e = String(email ?? "").trim().toLowerCase();
  if (!e) return false;
  return parseSuperAdminEmails(raw).has(e);
}

/**
 * Hapus site (super admin): the typed code must equal the site's kode EXACTLY
 * (no trim, no case folding), and the last remaining site can never go.
 */
export function deleteSiteIssue(site: { kode: string } | null, konfirmasiKode: string, totalSites: number): string | null {
  if (!site) return "Site tidak ditemukan.";
  if (totalSites <= 1) return "Site terakhir tidak bisa dihapus. Buat site lain dulu.";
  if (konfirmasiKode !== site.kode) return `Kode konfirmasi tidak cocok. Ketik persis: ${site.kode}`;
  return null;
}

/**
 * Hapus user (super admin): type the user's email (case-insensitive, trimmed),
 * never yourself, never the last active super admin.
 */
export function deleteUserIssue(input: { me: string; target: { id: string; email: string } | null; konfirmasiEmail: string; activeSuperAdmins: readonly string[] }): string | null {
  const { me, target } = input;
  if (!target) return "User tidak ditemukan.";
  if (target.id === me) return "Tidak bisa menghapus akun sendiri.";
  if (input.activeSuperAdmins.includes(target.id) && input.activeSuperAdmins.length <= 1) return "Super admin terakhir tidak bisa dihapus.";
  if (input.konfirmasiEmail.trim().toLowerCase() !== target.email.toLowerCase()) return `Email konfirmasi tidak cocok. Ketik persis: ${target.email}`;
  return null;
}
