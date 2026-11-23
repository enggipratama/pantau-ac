import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { signedIn } from "@/lib/app-auth";
import { getSql, withTransaction } from "@/lib/db";

const schema = z.object({
  site: z.string().min(1),
  prepareMonths: z.number().int().min(1).max(12),
  urgentMonths: z.number().int().min(0).max(12),
}).refine((x) => x.urgentMonths <= x.prepareMonths, { message: "Batas segera tidak boleh melebihi batas persiapan." });

export const savePlanThresholds = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(schema)
  .handler(async ({ data, context }) => {
    const { requireSite, audit } = await import("@/lib/access.server");
    const a = await requireSite(context.userId, data.site, "write");
    const sql = await getSql();
    await withTransaction(sql, async (tx) => {
      const previous = await tx<{ prepare_months: number; urgent_months: number }>`select prepare_months, urgent_months from sites where id = ${a.site.id} for update`;
      if (!previous.length) throw new Error("Site tidak ditemukan.");
      await tx`update sites set prepare_months = ${data.prepareMonths}, urgent_months = ${data.urgentMonths} where id = ${a.site.id}`;
      await audit(tx, {
        viewer: a.viewer, siteId: a.site.id, aksi: "ubah", entitas: "site_plan",
        entitasId: a.site.id, ringkasan: `Ubah batas monitoring ${a.site.nama}`,
        before: { prepareMonths: previous[0].prepare_months, urgentMonths: previous[0].urgent_months },
        after: { prepareMonths: data.prepareMonths, urgentMonths: data.urgentMonths },
      });
    });
    return { ok: true as const };
  });
