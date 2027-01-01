import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const local = (path) => fileURLToPath(new URL(path, import.meta.url));
export default defineConfig({
  root: local("../../"),
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [
      { find: "@/lib/role", replacement: local("./role.ts") },
      { find: "@/lib/historical-reconcile-api", replacement: local("./api.ts") },
      { find: "@/lib/mutation-sync", replacement: local("./sync.ts") },
      { find: "@", replacement: local("../../src") },
    ],
  },
  server: { host: "127.0.0.1", port: 8791, strictPort: true },
  build: {
    outDir: local("../../test-results/reconciliation-layout/bundle"),
    rollupOptions: { input: local("./index.html") },
  },
});
