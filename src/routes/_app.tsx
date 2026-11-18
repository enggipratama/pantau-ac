import { createFileRoute, Outlet, redirect, useRouterState } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { NoAccess } from "@/components/no-access";
import { getSnapshot } from "@/lib/api";
import { getAppContext } from "@/lib/session-api";

/**
 * Every app page needs a signed-in, active account with access to at least one
 * site. The active site comes from the server (cookie preference, validated
 * against the account's access); every server call re-checks it.
 */
export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ location }) => {
    const ctx = await getAppContext();
    if (!ctx.signedIn) {
      throw redirect({ to: "/login", search: { next: location.href, ...(ctx.reason === "inactive" ? { inactive: 1 as const } : {}) } });
    }
    if (ctx.mustChangePassword) throw redirect({ to: "/ganti-password" });
    return { app: ctx };
  },
  loader: async ({ context }) => {
    const app = context.app;
    if (!app.active) return { app, snapshot: null };
    return { app, snapshot: await getSnapshot({ data: { site: app.active.kode } }) };
  },
  pendingComponent: () => (
    <Shell>
      <p className="text-sm text-muted">Memuat data…</p>
    </Shell>
  ),
  component: function AppLayout() {
    const { app, snapshot } = Route.useLoaderData();
    const pathname = useRouterState({ select: (state) => state.location.pathname });
    // Pengaturan and the cross-site view do not need an active site.
    const siteFree = pathname.startsWith("/pengaturan") || pathname.startsWith("/semua-site");
    return <Shell app={app} snapshot={snapshot}>{snapshot || siteFree ? <Outlet /> : <NoAccess />}</Shell>;
  },
});
