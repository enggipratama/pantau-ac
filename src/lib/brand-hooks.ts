import { getRouteApi } from "@tanstack/react-router";
import type { Branding } from "@/lib/session-api";

const rootRoute = getRouteApi("__root__");

/** The branding the root loader read from app_settings (one source for every page). */
export function useBranding(): Branding {
  return rootRoute.useLoaderData() as Branding;
}
