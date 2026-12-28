import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { signedIn } from "@/lib/app-auth";
import { withTransaction } from "@/lib/db";
import { siteKode } from "@/lib/schemas";
import { lockEvents } from "@/lib/import-run";
import { planMasterImport, type MasterPlan } from "@/lib/master-import-plan";
import { readExistingMasters, applyMasterPlan } from "@/lib/master-import-store";

const short = z.string().max(120);
const status = z.enum(["Aktif", "Nonaktif"]).nullable();
const dataSchema = z.object({
  site: siteKode,
  sourceSite: siteKode.nullable().optional(),
  mode: z.enum(["add-only", "upsert"]).default("add-only"),
  reviewToken: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  data: z.object({
    units: z.array(z.object({ cn: z.string().trim().min(1).max(40), model: short, eqType: short, kategori: short, section: short, status, avgOverride: z.number().min(0).max(24).nullable() })).max(2000),
    components: z.array(z.object({ nama: z.string().trim().min(1).max(120), spoHm: z.number().int().min(0).max(1_000_000).nullable(), brand: short, status })).max(2000),
    problems: z.array(z.object({ nama: z.string().trim().min(1).max(120),workCategoryName:z.string().trim().max(80).optional() })).max(2000),
    categories: z.array(z.object({ nama: z.string().trim().min(1).max(120), avgHmHari: z.number().min(0).max(24).nullable() })).max(2000),
  }),
});
type Payload = z.infer<typeof dataSchema>;
const siteError = (data: Payload) => data.sourceSite && data.sourceSite !== data.site
  ? `File berasal dari site ${data.sourceSite}, bukan ${data.site}.` : null;

async function fingerprint(data: Payload, plan: MasterPlan) {
  const { createHash } = await import("node:crypto");
  return createHash("sha256").update(JSON.stringify([data.site,data.sourceSite??null,data.mode,data.data,plan])).digest("hex");
}

function summary(plan: MasterPlan) {
  return plan.groups.reduce((a,g)=>({added:a.added+g.added,updated:a.updated+g.updated,skipped:a.skipped+g.duplicate}),{added:0,updated:0,skipped:0});
}

export const previewMasters = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(dataSchema)
  .handler(async ({ data, context }) => {
    const { requireSite } = await import("@/lib/access.server");
    const { getSql } = await import("@/lib/db");
    const access = await requireSite(context.userId,data.site,"write");
    const plan = planMasterImport(data.data,await readExistingMasters(await getSql(),access.site.id),data.mode);
    const mismatch = siteError(data);
    if (mismatch) plan.errors.unshift(mismatch);
    const counts = summary(plan);
    return {groups:plan.groups, changes:plan.changes, categoryNotes:plan.categoryNotes, errors:plan.errors, canImport:!plan.errors.length && counts.added+counts.updated>0,
      reviewToken:await fingerprint(data,plan)};
  });

/** Atomic scoped insert/update. No deletion or rename of identity keys, and no
 * touching events. The upsert review must match the actual plan under lock. */
export const importMasters = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(dataSchema)
  .handler(async ({ data, context }) => {
    const { requireSite } = await import("@/lib/access.server");
    const access = await requireSite(context.userId,data.site,"write");
    const siteId = access.site.id;
    const fail = (message: string) => ({ok:false as const,message,added:0,updated:0,skipped:0});
    const mismatch = siteError(data);
    if (mismatch) return fail(mismatch);
    try {
      return await withTransaction(async tx => {
        await lockEvents(tx,siteId);
        await tx.query("select id from sites where id = $1 for update",[siteId]);
        const plan = planMasterImport(data.data,await readExistingMasters(tx,siteId,true),data.mode);
        if (plan.errors.length) return fail(plan.errors.slice(0,3).join(" "));
        if ((data.mode === "upsert" || data.reviewToken) && data.reviewToken !== await fingerprint(data,plan))
          return fail("Data master berubah sejak ditinjau. Pilih file lagi untuk memeriksa perubahan terbaru.");
        const counts = summary(plan);
        if (!counts.added && !counts.updated) return {ok:true as const,message:"Tidak ada perubahan.",...counts};
        await applyMasterPlan(tx,siteId,access.viewer,plan);
        return {ok:true as const,message:`${counts.added} baru · ${counts.updated} diubah · ${counts.skipped} dilewati.`,...counts};
      });
    } catch {
      return fail("Impor master gagal. Tidak ada data yang disimpan. Periksa format atau tinjau ulang.");
    }
  });
