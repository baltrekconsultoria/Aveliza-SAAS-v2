import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => ({
  plugins: [react()],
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
