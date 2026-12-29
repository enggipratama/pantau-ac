import { isProductionDeployment, PRODUCTION_ONLY_MESSAGE } from "@/lib/deployment-boundary";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { signedIn } from "@/lib/app-auth";
import { getSql } from "@/lib/db";

type Schedule = "off" | "daily" | "weekly";
const scheduled = new Set<Schedule>(["off","daily","weekly"]);
function configuration() {
  const apiKey = process.env.NEON_API_KEY;
  const projectId = process.env.NEON_PROJECT_ID;
  const parentBranch = process.env.NEON_BACKUP_SOURCE_BRANCH_ID;
  return { ready: isProductionDeployment() && !!(apiKey && projectId && parentBranch), automaticReady: !!process.env.CRON_SECRET && process.env.VERCEL_ENV === "production" && process.env.NEON_SNAPSHOT_PAID_PLAN === "true", apiKey, projectId, parentBranch };
}
async function readSchedule(): Promise<Schedule> {
  const sql = await getSql();
  const rows = await sql<{ value: string }>`select value from app_settings where key = 'backup.schedule'`;
  const value = rows[0]?.value as Schedule | undefined;
  return value && scheduled.has(value) ? value : "off";
}
async function superadmin(userId: string) {
  const { requireSuperAdmin } = await import("@/lib/access.server");
  return requireSuperAdmin(userId);
}

/** Creates a native Neon snapshot without using branch quota. The source database stays unchanged. */
export async function snapshotDatabase(kind: "manual" | "automatic") {
  if(!isProductionDeployment())return {ok:false as const,message:PRODUCTION_ONLY_MESSAGE};
  const cfg = configuration();
  if (!cfg.ready) throw new Error("Atur NEON_API_KEY, NEON_PROJECT_ID, dan NEON_BACKUP_SOURCE_BRANCH_ID di Vercel terlebih dahulu.");
  const sql = await getSql();
  if (process.env.VERCEL_ENV === "production" && process.env.NEON_SNAPSHOT_PAID_PLAN !== "true") {
    const message = "Neon project MEKTEK masih paket Free: maksimal 1 snapshot manual dan snapshot harian berjadwal tidak tersedia. Snapshot sebelum rilis tetap disimpan. Gunakan Neon Launch atau cadangan eksternal pg_dump.";
    return { ok: false as const, message };
  }
  const { randomBytes } = await import("node:crypto");
  const now = new Date();
  const stamp = now.toISOString().replace(/[-:.TZ]/g,"").slice(0,14);
  const tag = (process.env.VERCEL_ENV || "local").replace(/[^a-z0-9-]/gi, "").toLowerCase();
  const name = `mektek-backup-${tag}-${stamp}-${randomBytes(3).toString("hex")}`;
  try {
    const response = await fetch(`https://console.neon.tech/api/v2/projects/${encodeURIComponent(cfg.projectId!)}/branches/${encodeURIComponent(cfg.parentBranch!)}/snapshot`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) {
      const details = await response.text().catch(() => "");
      const safeDetails = details.slice(0, 250).replace(/[\r\n<>]/g, " ");
      throw new Error(`Neon menolak snapshot (HTTP ${response.status}). ${safeDetails || "Periksa kuota dan batas paket Neon."}`);
    }
    const result = await response.json() as { snapshot?: { id?: string; name?: string } };
    if (!result.snapshot?.id) throw new Error("Respons Neon tidak memuat ID snapshot.");
    await sql`insert into database_backup_runs(kind, branch_id, branch_name, status)
      values (${kind}, ${result.snapshot.id}, ${result.snapshot.name || name}, 'success')`;
    if (kind === "automatic") {
      // Retain only five automatic app-managed snapshots; leave manual and pre-release snapshots untouched.
      const old = await sql<{ id: number; branch_id: string; branch_name: string }>`
        select id, branch_id, branch_name from database_backup_runs
        where kind = 'automatic' and status = 'success' and deleted_at is null
        order by id desc offset 5`;
      for (const entry of old) {
        if (!entry.branch_id?.startsWith("snap-") || !entry.branch_name?.startsWith("mektek-backup-")) continue;
        try {
          const deleted = await fetch(`https://console.neon.tech/api/v2/projects/${encodeURIComponent(cfg.projectId!)}/snapshots/${encodeURIComponent(entry.branch_id)}`, {
            method: "DELETE",
            headers: { Authorization: `Bearer ${cfg.apiKey}` },
            signal: AbortSignal.timeout(20_000),
          });
          if (deleted.ok || deleted.status === 404)
            await sql`update database_backup_runs set deleted_at = now() where id = ${entry.id}`;
        } catch {
          // Failed retention cleanup must not invalidate a successfully created snapshot.
          // The next scheduled run will retry pruning the recorded stale backup.
        }
      }
    }
    return { ok: true as const, branch: result.snapshot.name || name, id: result.snapshot.id };
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0,350) : "Pencadangan gagal.";
    await sql`insert into database_backup_runs(kind, status, error_message) values (${kind}, 'failed', ${message})`;
    return { ok: false as const, message };
  }
}
export const getBackupOverview = createServerFn({ method: "GET" })
  .middleware([signedIn])
  .handler(async ({ context }) => {
    await superadmin(context.userId);
    const sql = await getSql();
    const runs = await sql<{ id: number; kind: string; branch_name: string | null; branch_id: string | null; status: string; error_message: string | null; deleted_at: string | null; created_at: string }>`
      select id, kind, branch_name, branch_id, status, error_message, deleted_at::text, created_at::text
      from database_backup_runs order by id desc limit 20`;
    return { environment: process.env.VERCEL_ENV ?? "local", configured: configuration().ready, automaticReady: configuration().automaticReady, schedule: await readSchedule(),
      runs: runs.map((run) => ({ ...run, id: Number(run.id) })) };
  });
export const saveBackupSchedule = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.object({ schedule: z.enum(["off","daily","weekly"]) }))
  .handler(async ({ data, context }) => {
    await superadmin(context.userId);
    if(!isProductionDeployment())return {ok:false as const,message:PRODUCTION_ONLY_MESSAGE};
    if (data.schedule !== "off" && !configuration().ready)
      return { ok: false as const, message: "Hubungkan API Neon dan branch sumber dulu sebelum mengaktifkan pencadangan otomatis." };
    if (data.schedule !== "off" && !configuration().automaticReady)
      return { ok: false as const, message: process.env.NEON_SNAPSHOT_PAID_PLAN !== "true" ? "Neon Free tidak mendukung snapshot harian otomatis. Upgrade ke Neon Launch atau gunakan cadangan eksternal." : "Pencadangan terjadwal hanya berjalan di Production dengan CRON_SECRET." };
    const sql = await getSql();
    await sql`insert into app_settings(key, value) values ('backup.schedule', ${data.schedule})
      on conflict (key) do update set value = excluded.value`;
    return { ok: true as const };
  });
export const createManualBackup = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .handler(async ({ context }) => {
    await superadmin(context.userId);
    return snapshotDatabase("manual");
  });
export async function scheduledBackupIfDue() {
  if(!isProductionDeployment())return {skipped:"not-production"};
  const schedule = await readSchedule();
  if (schedule === "off") return { skipped: "disabled" };
  // Vercel invokes this route at 02:00 WIB daily (19:00 UTC).
  if (schedule === "weekly" && new Date().getUTCDay() !== 6) return { skipped: "weekly" };
  const result = await snapshotDatabase("automatic");
  return result;
}
