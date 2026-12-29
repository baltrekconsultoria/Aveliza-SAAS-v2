import {mergeConfig} from 'vite';
import base from '../../vite.t1-local.config';
export default mergeConfig(base,{envDir:'./scripts/qa/int-f03-5c5a-empty-env',build:{outDir:'./dist/net09-f4-offline',emptyOutDir:true}});
