import { RouteSkeleton } from "@/components/app-loading";
import { createRouter } from "@tanstack/react-router";
import { AppErrorComponent } from "@/lib/error-component";
import { previewPathRewrite } from "@/lib/preview-path-prefix";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
  return createRouter({
    routeTree,
    rewrite: previewPathRewrite(),
    defaultErrorComponent: AppErrorComponent,
    defaultPendingComponent: RouteSkeleton,
    defaultPendingMs: 180,
    defaultPendingMinMs: 0,
    // Hemat transfer Neon: loader (snapshot penuh) dipakai ulang 30 detik
    // antar-navigasi; setiap simpan/hapus sudah router.invalidate().
    defaultStaleTime: 30_000,
  });
}
