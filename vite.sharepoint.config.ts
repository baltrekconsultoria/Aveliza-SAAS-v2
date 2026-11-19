import { defineConfig, loadEnv, normalizePath } from "vite";
import react from "@vitejs/plugin-react";
import { isSharePointPublishableKey, sharePointProjectOrigin } from "./src/qaSharePoint/config";

export default defineConfig(({ mode, command }) => {
  const fixtures = mode === "sharepoint-fixtures";
  const root = normalizePath(process.cwd()) + "/";
  const env = fixtures ? {} : loadEnv(mode, process.cwd(), "VITE_SUPABASE_");
  const endpoint = sharePointProjectOrigin(env.VITE_SUPABASE_URL);
  const publishable = isSharePointPublishableKey(env.VITE_SUPABASE_PUBLISHABLE_KEY);
  if (env.VITE_SUPABASE_URL && !endpoint) throw new Error("SharePoint QA requires an HTTPS Supabase origin.");
  if (env.VITE_SUPABASE_PUBLISHABLE_KEY && !publishable) {
    throw new Error("SharePoint QA requires a Supabase publishable key (sb_publishable_).");
  }

  return {
    base: command === "build" ? "/qa-sharepoint/" : "/",
    plugins: [react(), {
      name: "sharepoint-qa-isolation",
      apply: "build",
      transformIndexHtml() {
        return [{
          tag: "meta",
          attrs: { "http-equiv": "Content-Security-Policy", content: "connect-src " + (endpoint && publishable ? endpoint : "'none'") },
          injectTo: "head-prepend",
        }];
      },
      generateBundle(_, bundle) {
        const modules = Object.values(bundle).flatMap(item => item.type === "chunk" ? Object.keys(item.modules) : [])
          .map(id => id.startsWith(root) ? "/" + id.slice(root.length) : id);
        const forbidden = modules.filter(id => /\/(?:qaDemo|qaHardware)\/|LocalTcpReadonlyScaleProvider|AppRouter|AuthProvider|MockAuthAdapter|\/lib\/supabase\.ts$|posthog/i.test(id) ||
          (fixtures ? /\/qaSharePoint\/live\.tsx$|\/node_modules\/@supabase\//.test(id) : /\/qaSharePoint\/fixtures\.ts$/.test(id)));
        if (forbidden.length) this.error("Unexpected QA dependencies: " + forbidden.join(", "));
        this.warn("SharePoint QA isolation passed (" + (fixtures ? "fixtures" : "authenticated shell") + ")");
      },
    }],
    publicDir: false,
    cacheDir: ".vite-qa-sharepoint",
    server: { host: "127.0.0.1", port: 4175, strictPort: true },
    preview: { host: "127.0.0.1", port: 4175, strictPort: true },
    build: {
      outDir: fixtures ? "dist-qa-sharepoint" : "dist-qa-sharepoint-live",
      sourcemap: false,
      rollupOptions: { input: "qa-sharepoint/index.html" },
    },
  };
});
