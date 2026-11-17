/**
 * Vercel routes domains attached to a project to its deployment. During
 * production auth requests, trust the exact external request origin so a newly
 * attached project domain works without a separately maintained origin list.
 * Never use the browser-supplied Origin or Host headers to construct this value.
 */
export function vercelPreviewDeploymentOrigin(
  vercelUrl: string | undefined,
  isVercel: boolean,
  environment: string | undefined,
): string | null {
  if (!isVercel || environment !== "preview" || !vercelUrl) return null;

  try {
    const url = new URL(vercelUrl.includes("://") ? vercelUrl : `https://${vercelUrl}`);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
    if (url.pathname !== "/" || url.search || url.hash) return null;
    if (!url.hostname.toLowerCase().endsWith(".vercel.app")) return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function vercelProductionRequestOrigin(
  request: Request | undefined,
  enabled: boolean,
): string | null {
  if (!enabled || !request) return null;

  try {
    const url = new URL(request.url);
    if (url.protocol !== "https:" || !url.hostname || url.username || url.password) return null;
    if (url.hostname === "localhost" || url.hostname.endsWith(".localhost")) return null;
    return url.origin;
  } catch {
    return null;
  }
}
