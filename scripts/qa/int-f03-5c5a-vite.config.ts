import {mergeConfig} from 'vite';
import base from '../../vite.t1-local.config';
// La prueba pasa configuración ficticia explícita; no lee archivos de entorno.
export default mergeConfig(base,{envDir:'./scripts/qa/int-f03-5c5a-empty-env',build:{outDir:'./dist/int-f03-5c5a-offline',emptyOutDir:true}});
