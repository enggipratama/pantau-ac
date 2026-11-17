import { getRouteApi } from "@tanstack/react-router";
import { authErrorKind } from "@/lib/app-auth";
import type { Snapshot } from "@/lib/api";
import type { AppContext } from "@/lib/session-api";

const appRoute = getRouteApi("/_app");

type SiteSnapshot = Snapshot & { site: { kode: string; nama: string }; role: string };

/** The active site's data (only rendered when the account has a site). */
export function useSnapshot(): SiteSnapshot {
  return appRoute.useLoaderData({ select: (data) => data.snapshot as SiteSnapshot });
}

export function useAppContext(): Extract<AppContext, { signedIn: true }> {
  return appRoute.useLoaderData({ select: (data) => data.app });
}

/** Kode of the active site, sent with every call (the server re-checks access). */
export function useSiteKode(): string {
  return appRoute.useLoaderData({ select: (data) => data.snapshot?.site.kode ?? "" });
}

export function useSiteName(): string {
  return appRoute.useLoaderData({ select: (data) => data.snapshot?.site.nama ?? "" });
}

/** True when the caller may change data on the active site (super admin or site admin). */
export function useIsAdmin(): boolean {
  return appRoute.useLoaderData({ select: (data) => data.snapshot?.role === "admin" || data.snapshot?.role === "superadmin" });
}

/** Indonesian text for a rejected call. */
export function adminErrorMessage(err: unknown): string {
  const kind = authErrorKind(err);
  if (kind === "unauthorized") return "Sesi berakhir. Masuk lagi lalu ulangi.";
  if (kind === "forbidden") return "Akun ini tidak punya hak mengubah data di site ini.";
  if (kind === "password_change") return "Ganti kata sandi dulu.";
  return "Gagal tersimpan, coba lagi. Isian tidak hilang.";
}
