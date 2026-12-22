import { createFileRoute } from "@tanstack/react-router";
import { getSql } from "@/lib/db";
import { DEFAULT_ACCENT, PAGE_BG } from "@/lib/site-rules";

/**
 * Public brand endpoints, all from ONE source (app_settings + app_assets,
 * edited in Pengaturan → Website by a super admin; no redeploy):
 * - /api/brand/logo, /api/brand/favicon: image bytes. The page links carry the
 *   content hash (?v=), so they are cached for a year and a new upload changes
 *   the URL. No upload yet → redirect to the bundled default file.
 * - /api/brand/manifest: the PWA manifest (name, short_name, colors, icons).
 */
const DEFAULT_FILE: Record<string, string> = { logo: "/logo.jpg", favicon: "/favicon.svg" };

export const Route = createFileRoute("/api/brand/$kind")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const kind = params.kind;
        if (kind === "manifest") {
          const { readBranding, DEFAULT_BRAND } = await import("@/lib/session-api");
          // Database down must not 500 the manifest: fall back to defaults.
          const brand = await readBranding().catch(() => ({ ...DEFAULT_BRAND, accent: null, logo: null, favicon: null, emailReset: false }));
          const icon = brand.logo ?? DEFAULT_FILE.logo;
          const body = {
            name: brand.name,
            short_name: brand.shortName,
            id: "/",
            start_url: "/",
            scope: "/",
            display: "standalone",
            background_color: PAGE_BG,
            theme_color: PAGE_BG,
            icons: [
              { src: icon, sizes: "192x192", type: brand.logo ? "image/png" : "image/jpeg", purpose: "any" },
              { src: icon, sizes: "512x512", type: brand.logo ? "image/png" : "image/jpeg", purpose: "any" },
            ],
          };
          return new Response(JSON.stringify(body), {
            headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=300" },
          });
        }
        if (!(kind in DEFAULT_FILE)) return new Response("Not found", { status: 404 });
        // Database down must not 500 the logo/favicon: serve the bundled default.
        // ETag dulu (sha saja): cocok = 304 tanpa menarik bytes dari Neon.
        const meta = await getSql()
          .then((sql) => sql<{ sha256: string }>`select sha256 from app_assets where kind = ${kind}`)
          .catch(() => []);
        const etag = meta[0] ? `"${meta[0].sha256.slice(0, 32)}"` : null;
        if (etag && request.headers.get("if-none-match") === etag) {
          return new Response(null, { status: 304, headers: { ETag: etag, "Cache-Control": "public, max-age=31536000, immutable" } });
        }
        const rows = meta[0] ? await getSql()
          .then((sql) => sql<{ mime: string; bytes: Uint8Array; sha256: string }>`select mime, bytes, sha256 from app_assets where kind = ${kind}`)
          .catch(() => []) : [];
        const row = rows[0];
        if (!row) return new Response(null, { status: 302, headers: { Location: DEFAULT_FILE[kind], "Cache-Control": "no-store" } });
        return new Response(new Uint8Array(row.bytes), {
          headers: {
            "Content-Type": row.mime,
            "Cache-Control": "public, max-age=31536000, immutable",
            ETag: `"${row.sha256.slice(0, 32)}"`,
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "default-src 'none'",
          },
        });
      },
    },
  },
});
