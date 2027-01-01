import { createRoot } from "react-dom/client";
import {
  createRootRoute,
  createRouter,
  createMemoryHistory,
  RouterProvider,
} from "@tanstack/react-router";
import { HistoricalReconciliation } from "@/components/historical-reconciliation";
import "@/styles.css";

const root = createRootRoute({
  component: () => (
    <main className="app-workspace p-3">
      <HistoricalReconciliation today="2027-01-01" />
    </main>
  ),
});
const router = createRouter({
  routeTree: root,
  history: createMemoryHistory({ initialEntries: ["/"] }),
});
createRoot(document.getElementById("root")!).render(<RouterProvider router={router} />);
