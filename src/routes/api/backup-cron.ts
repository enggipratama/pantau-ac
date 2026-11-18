import { createFileRoute } from "@tanstack/react-router";
import { scheduledBackupIfDue } from "@/lib/backup-api";

/** Vercel Cron daily 19:00 UTC = 02:00 WIB. Fail closed if secret is not configured. */
export const Route = createFileRoute("/api/backup-cron")({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        const secret = process.env.CRON_SECRET;
        if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`)
          return new Response("Unauthorized", { status: 401 });
        const result = await scheduledBackupIfDue();
        return Response.json(result, { status: "ok" in result && result.ok === false ? 503 : 200 });
      },
    },
  },
});
