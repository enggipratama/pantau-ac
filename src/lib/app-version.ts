import { APP_VERSION, type BuildInfo } from "@/lib/build-info";

declare const __MEKTEK_BUILD__: BuildInfo;

/** Build-time constant, shared by the server and browser. No runtime API or DB needed. */
export const appBuild: BuildInfo = typeof __MEKTEK_BUILD__ !== "undefined"
  ? __MEKTEK_BUILD__
  : { version: APP_VERSION, environment: "local", commit: null, builtAt: null };
