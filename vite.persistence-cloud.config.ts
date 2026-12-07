import {defineConfig} from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({plugins:[react()],publicDir:false,envDir:"src/qaPersistence",envPrefix:"VITE_P06_",build:{outDir:"dist-qa-persistence-cloud-ro",emptyOutDir:true,sourcemap:false,rollupOptions:{input:"qa-persistence-cloud.html"}},server:{host:"127.0.0.1"}});
