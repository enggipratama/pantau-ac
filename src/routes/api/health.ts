import { createFileRoute } from "@tanstack/react-router";

/** Public liveness check; reveals nothing. */
export const Route = createFileRoute("/api/health")({
  server: { handlers: { GET: () => Response.json({ ok: true }) } },
});
