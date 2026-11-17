// Node module hooks for the app's unit tests: resolve the "@/..." alias (see
// tsconfig paths) to src/*.ts, and extension-less relative .ts imports.
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SRC = new URL("../src/", import.meta.url);

function withTs(url) {
  for (const candidate of [url, `${url}.ts`, `${url}.tsx`, `${url}/index.ts`]) {
    if (existsSync(fileURLToPath(candidate))) return candidate;
  }
  return url;
}

export async function resolve(specifier, context, next) {
  if (specifier.startsWith("@/")) {
    return next(withTs(new URL(specifier.slice(2), SRC).href), context);
  }
  if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.includes("/src/")) {
    const target = new URL(specifier, context.parentURL).href;
    if (!/\.[cm]?[jt]sx?$|\.json$/.test(specifier)) return next(withTs(target), context);
  }
  return next(specifier, context);
}
