import { defineConfig, normalizePath, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { renameSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const gitValue = (args: string[]) => {
  try { return execFileSync("git", args, { encoding: "utf8" }).trim(); }
  catch { return "unavailable"; }
};
const hwIsolation: Plugin = {
  name: "aveliza-hardware-qa-isolation",
  generateBundle(_opts, bundle) {
    const modules = Object.values(bundle).flatMap(entry => entry.type === "chunk" ? Object.keys(entry.modules) : []);
    const root = normalizePath(process.cwd()) + "/";
    const prohibited = modules.filter(id => /supabase|sharepoint|graph|AppRouter|AuthProvider|repository|analytics|posthog/i.test(
      id.startsWith(root) ? id.slice(root.length) : id,
    ));
    if (prohibited.length) this.error("Hardware QA imports forbidden operational modules: " + prohibited.join(", "));
    const unreviewed = modules.filter(id => id.includes("/node_modules/") &&
      !/\/node_modules\/(react|react-dom|scheduler|lucide-react)\//.test(id));
    if (unreviewed.length) this.error("Unreviewed hardware QA dependencies: " + unreviewed.join(", "));
    const project = modules.filter(id => id.includes("/src/") && !id.includes("/node_modules/"));
    let checkedProvider = false;
    for (const id of project) {
      if (!/\.(tsx?|jsx?)$/.test(id)) continue;
      const code = readFileSync(id, "utf8");
      const hasNetwork = /\b(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon)\b|serviceWorker|import\.meta\.env|\bimport\s*\(/.test(code);
      if (hasNetwork && !id.endsWith("/LocalTcpReadonlyScaleProvider.ts")) this.error("Unexpected hardware QA network call: " + id);
      if (id.endsWith("/LocalTcpReadonlyScaleProvider.ts")) {
        checkedProvider = true;
        if (!code.includes('http://127.0.0.1:18768/api/pesos') || /WebSocket|localStorage|sessionStorage|indexedDB/.test(code)) {
          this.error("Unsafe local TCP provider implementation");
        }
      }
      if (/\b(localStorage|sessionStorage|indexedDB)\b/.test(code)) this.error("Unexpected persistent browser storage: " + id);
    }
    if (!checkedProvider) this.error("Hardware provider not bundled");
    this.warn("HW-01: hardware QA bundle isolation checks passed");
  },
  closeBundle() {
    renameSync("dist-qa-hardware/qa-hardware.html", "dist-qa-hardware/index.html");
  },
};

export default defineConfig({
  base: "/qa-hardware/",
  publicDir: false,
  envDir: "src/qaHardware",
  plugins: [react(), tailwindcss(), hwIsolation],
  build: {
    outDir: "dist-qa-hardware",
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: { input: "qa-hardware.html" },
  },
  define: {
    __QA_BUILD__: JSON.stringify({
      commit: gitValue(["rev-parse", "--short=12", "HEAD"]),
      builtAt: new Date().toISOString(), buildId: "F2-HW-01",
      dirty: gitValue(["status", "--porcelain"]).length > 0,
    }),
  },
});
