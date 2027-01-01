import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { signedIn } from "@/lib/app-auth";
import { withTransaction } from "@/lib/db";
import { validateSelection } from "@/lib/historical-reconcile";
import {
  readReconciliation,
  reconciliationSignature,
  persistReconciliation,
} from "@/lib/historical-reconcile-run";
import { todayInWita } from "@/lib/engine";
import { siteKode } from "@/lib/schemas";
import { dbMessage } from "@/lib/import-plan";

const historicalSchema = z.object({
  site: siteKode,
  from: z.string().max(10),
  to: z.string().max(10),
  filename: z.string().min(1).max(250),
  decisions: z
    .array(
      z.object({
        key: z.string().max(180),
        kind: z.enum(["hm", "replace"]),
        parts: z.array(z.string().min(1).max(500)).max(100),
      }),
    )
    .max(8000)
    .optional(),
  rows: z
    .array(
      z.object({
        sheet: z.string().min(1).max(31),
        row: z.number().int().min(4).max(1048576),
        cn: z.string().max(120),
        tanggal: z.string().max(10),
        hm: z.number().int().min(0).max(10_000_000).nullable(),
        problem: z.string().max(500),
        activity: z.string().max(4000),
        mechanic: z.string().max(1000),
      }),
    )
    .min(1)
    .max(8000),
});
const applySchema = historicalSchema.extend({
  signature: z.string().regex(/^[a-f0-9]{64}$/),
  selected: z.array(z.string().max(180)).min(1).max(8000),
  reason: z.string().trim().min(5).max(500),
});

export const previewHistoricalReconciliation = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(historicalSchema)
  .handler(async ({ data, context }) => {
    const { requireSite } = await import("@/lib/access.server");
    const access = await requireSite(context.userId, data.site, "write");
    if (!data.from || !data.to || data.from > data.to || data.to > todayInWita())
      return { ok: false as const, message: "Periode tidak valid." };
    try {
      return await withTransaction(async (tx) => {
        const { groups, partOptions } = await readReconciliation(
          tx,
          access.site.id,
          data,
          todayInWita(),
        );
        return {
          ok: true as const,
          groups,
          partOptions,
          signature: await reconciliationSignature(access.site.id, data, groups),
        };
      });
    } catch {
      return {
        ok: false as const,
        message: "Tidak dapat membaca data site atau periode. Periksa file dan coba lagi.",
      };
    }
  });

export const applyHistoricalReconciliation = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(applySchema)
  .handler(async ({ data, context }) => {
    const { requireSite, audit } = await import("@/lib/access.server");
    const access = await requireSite(context.userId, data.site, "write"),
      siteId = access.site.id;
    try {
      return await withTransaction(async (tx) => {
        const { groups, events } = await readReconciliation(tx, siteId, data, todayInWita());
        if ((await reconciliationSignature(siteId, data, groups)) !== data.signature)
          return {
            ok: false as const,
            message: "Data berubah sejak pratinjau. Jalankan pengecekan ulang.",
          };
        let selected;
        try {
          selected = validateSelection(groups, data.selected, events);
        } catch (err) {
          return {
            ok: false as const,
            message: err instanceof Error ? err.message : "Pilihan tidak valid.",
          };
        }
        return persistReconciliation(tx, siteId, data, selected, (writer, entry) =>
          audit(writer, { ...entry, viewer: access.viewer }),
        );
      });
    } catch (err) {
      return { ok: false as const, message: "Tidak ada koreksi yang disimpan. " + dbMessage(err) };
    }
  });
