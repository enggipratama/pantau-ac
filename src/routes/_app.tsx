import { createFileRoute, Outlet } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { getRole, getSnapshot } from "@/lib/api";

export const Route = createFileRoute("/_app")({
  // Read pages are public (guest = read-only). The role only decides which
  // buttons show; every change is still checked by `adminAuth` on the server.
  loader: async () => {
    const [snapshot, who] = await Promise.all([
      getSnapshot(),
      getRole().catch(() => ({ role: "guest" as const, signedIn: false })),
    ]);
    return { ...snapshot, role: who.role, signedIn: who.signedIn };
  },
  pendingComponent: () => (
    <Shell>
      <p className="text-sm text-muted">Memuat data…</p>
    </Shell>
  ),
  component: function AppLayout() {
    const { logo, role, signedIn } = Route.useLoaderData();
    return (
      <Shell logo={logo} isAdmin={role === "admin"} signedIn={signedIn}>
        <Outlet />
      </Shell>
    );
  },
});
