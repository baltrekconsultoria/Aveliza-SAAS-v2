import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode, command }) => ({
  base: command === "build" ? "/qa-sharepoint/" : "/",
  plugins: [react(), {
    name: "sharepoint-qa-isolation",
    generateBundle(_, bundle) {
      const modules = Object.values(bundle).flatMap(item => item.type === "chunk" ? Object.keys(item.modules) : []);
      const live = mode === "sharepoint-live";
      const forbidden = modules.filter(id => /\/(?:qaDemo|qaHardware)\/|LocalTcpReadonlyScaleProvider|AppRouter/.test(id) ||
        (live ? /\/qaSharePoint\/fixtures\.ts$/.test(id) : /\/qaSharePoint\/live\.tsx$|\/node_modules\/@supabase\//.test(id)));
      if (forbidden.length) this.error("Unexpected QA dependencies: " + forbidden.join(", "));
      this.warn("SharePoint QA isolation passed (" + (live ? "authenticated shell" : "fixtures") + ")");
    },
  }],
  publicDir: false,
  cacheDir: ".vite-qa-sharepoint",
  server: { host: "127.0.0.1", port: 4175, strictPort: true },
  preview: { host: "127.0.0.1", port: 4175, strictPort: true },
  build: {
    outDir: mode === "sharepoint-live" ? "dist-qa-sharepoint-live" : "dist-qa-sharepoint",
    sourcemap: false,
    rollupOptions: { input: "qa-sharepoint/index.html" },
  },
}));
