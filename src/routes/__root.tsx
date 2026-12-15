import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import type { CSSProperties } from "react";
import { AuthProvider } from "@/lib/auth/provider";
import { PreviewHostBridge } from "@/components/preview-host-bridge";
import { DEFAULT_ACCENT } from "@/lib/site-rules";
import { DEFAULT_BRAND, getBranding, type Branding } from "@/lib/session-api";
import { NotFoundPage } from "@/components/error-pages";
import appCss from "../styles.css?url";

const FALLBACK: Branding = { ...DEFAULT_BRAND, accent: null, logo: null, favicon: null, emailReset: false };

export const Route = createRootRoute({
  // Branding is public (the login page shows it too) and editable in Pengaturan
  // without a redeploy; logo/favicon URLs carry a content hash.
  loader: async (): Promise<Branding> => getBranding().catch(() => FALLBACK),
  staleTime: 60_000,
  notFoundComponent: NotFoundPage,
  head: ({ loaderData }) => {
    const brand = loaderData ?? FALLBACK;
    return {
      meta: [
        { charSet: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
        { title: brand.name },
        { name: "description", content: brand.subtitle || `${brand.name}: umur pakai komponen AC alat berat` },
        { name: "theme-color", content: brand.accent ?? DEFAULT_ACCENT },
        { name: "apple-mobile-web-app-title", content: brand.shortName },
        { name: "application-name", content: brand.name },
      ],
      links: [
        { rel: "icon", href: brand.favicon ?? "/api/brand/favicon" },
        { rel: "preconnect", href: "https://fonts.googleapis.com" },
        { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
        {
          rel: "stylesheet",
          href: "https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap",
        },
        { rel: "stylesheet", href: appCss },
        // Dynamic manifest + icons from Pengaturan (the platform PWA middleware's
        // own host-named manifest link is added after this one; browsers use the first).
        { rel: "manifest", href: "/api/brand/manifest" },
        { rel: "apple-touch-icon", href: brand.logo ?? "/api/brand/logo" },
      ],
    };
  },
  component: function Root() {
    const brand = Route.useLoaderData() ?? FALLBACK;
    // Accent (checked for WCAG contrast on save) replaces the steel color everywhere.
    const style = brand.accent ? ({ "--color-steel": brand.accent } as CSSProperties) : undefined;
    return (
      <html lang="id" style={style} suppressHydrationWarning>
        <head>
          <HeadContent />
        </head>
        <body>
          <PreviewHostBridge />
          <AuthProvider>
            <Outlet />
          </AuthProvider>
          <Scripts />
        </body>
      </html>
    );
  },
});
