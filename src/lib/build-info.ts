/** Release number is bumped deliberately for each release (SemVer). */
export const APP_VERSION = "1.0.0";

export type BuildInfo = {
  version: string;
  environment: "production" | "development" | "preview" | "local";
  commit: string | null;
  builtAt: string | null;
};

/** Only explicitly allowed public build metadata is passed to the client. */
export function createBuildInfo(env: {
  VERCEL_ENV?: string;
  VERCEL_GIT_COMMIT_REF?: string;
  VERCEL_GIT_COMMIT_SHA?: string;
  GITHUB_SHA?: string;
}, builtAt: string): BuildInfo {
  const environment = env.VERCEL_ENV === "production" ? "production"
    : env.VERCEL_ENV === "preview" ? (env.VERCEL_GIT_COMMIT_REF === "development" ? "development" : "preview")
    : "local";
  const sha = env.VERCEL_GIT_COMMIT_SHA || env.GITHUB_SHA;
  return {
    version: APP_VERSION,
    environment,
    commit: sha && /^[a-f0-9]{40}$/i.test(sha) ? sha.slice(0, 8).toLowerCase() : null,
    builtAt,
  };
}

export function versionLabel(info: BuildInfo): string {
  const suffix = { production: "", development: "-dev", preview: "-preview", local: "-local" }[info.environment];
  return "v" + info.version + suffix;
}

export function buildDateLabel(builtAt: string | null): string {
  if (!builtAt) return "Tidak tersedia";
  const date = new Date(builtAt);
  if (!Number.isFinite(date.getTime())) return "Tidak tersedia";
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Makassar",
  }).format(date) + " WITA";
}
