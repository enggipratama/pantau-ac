/** Protect production-only operations even when a Preview has stale secrets. */
export function isProductionDeployment(env: { VERCEL_ENV?: string } = process.env): boolean {
  return env.VERCEL_ENV === "production";
}
export function productionStandbyUrl(env: { VERCEL_ENV?: string; TEMPDB2_DATABASE_URL?: string; PRISMA_SYNC_DATABASE_URL?: string } = process.env): string | undefined {
  return isProductionDeployment(env) ? (env.TEMPDB2_DATABASE_URL || env.PRISMA_SYNC_DATABASE_URL)?.trim() || undefined : undefined;
}
export const PRODUCTION_ONLY_MESSAGE = "Cadangan produksi hanya tersedia pada lingkungan produksi.";
