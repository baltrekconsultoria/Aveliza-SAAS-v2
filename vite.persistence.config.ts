import {defineConfig} from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({plugins:[react()],publicDir:false,envDir:"src/qaPersistence",build:{outDir:"dist-qa-persistence-local",emptyOutDir:true,sourcemap:false,rollupOptions:{input:"qa-persistence.html"}},server:{host:"127.0.0.1"}});
