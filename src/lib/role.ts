import { getRouteApi } from "@tanstack/react-router";
import { authErrorKind } from "@/lib/app-auth";

const appRoute = getRouteApi("/_app");

/** True when the signed-in caller is an admin (from the /_app loader). */
export function useIsAdmin(): boolean {
  return appRoute.useLoaderData({ select: (data) => data.role === "admin" });
}

/** Indonesian text for a rejected admin-only call. */
export function adminErrorMessage(err: unknown): string {
  const kind = authErrorKind(err);
  if (kind === "unauthorized") return "Sesi berakhir atau belum masuk. Masuk sebagai admin lalu ulangi.";
  if (kind === "forbidden") return "Akun ini bukan admin, jadi tidak bisa mengubah data.";
  return "Gagal tersimpan, coba lagi. Isian tidak hilang.";
}
