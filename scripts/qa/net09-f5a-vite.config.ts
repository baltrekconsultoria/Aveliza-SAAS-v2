// QA aislada: se sustituye únicamente la comparación de origen en memoria; nunca se despliega.
import {mergeConfig,type Plugin} from 'vite';
import base from '../../vite.t1-local.config';
import {mkdirSync,writeFileSync} from 'node:fs';
let changed=0;
const fakeOrigin:Plugin={name:'net09-f5a-synthetic-origin',enforce:'pre',transform(code,id){if(id.replaceAll('\\','/').endsWith('/src/t1ReadLocal/main.tsx')){const original='https://tvwjtuotawpamkgtiote.supabase.co';if(!code.includes(original)||code.split(original).length!==2)throw Error('ORIGIN_LAYOUT_DRIFT');changed++;return code.replace(original,'http://127.0.0.1:54321')}},generateBundle(_o,bundle){if(changed!==1)throw Error('ORIGIN_NOT_REPLACED');const modules=[...new Set(Object.values(bundle).flatMap(x=>x.type==='chunk'?Object.keys(x.modules):[]))].sort();mkdirSync('dist',{recursive:true});writeFileSync('dist/net09-f5a-modules.txt',modules.join('\n')+'\n')}};
export default mergeConfig(base,{envDir:'./scripts/qa/int-f03-5c5a-empty-env',plugins:[fakeOrigin],build:{outDir:'dist/net09-f5a-synthetic',emptyOutDir:true}});
