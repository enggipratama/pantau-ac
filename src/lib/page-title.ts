import type { Branding } from "@/lib/session-api";

/** "<page> · <web name>" from the root loader's branding (Pengaturan → Website). */
export function pageTitle(matches: ReadonlyArray<{ routeId: string; loaderData?: unknown }>, page: string) {
  const brand = matches.find((m) => m.routeId === "__root__")?.loaderData as Branding | undefined;
  const name = brand?.name ?? "";
  return { meta: [{ title: name ? `${page} · ${name}` : page }] };
}
