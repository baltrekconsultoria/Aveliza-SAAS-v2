// Use npm-ci verified dependencies and standard esbuild Node interop, not experimental Deno bundle.
import {build,version} from "esbuild";
import {isBuiltin} from "node:module";
import {readFileSync,realpathSync,writeFileSync} from "node:fs";
import {dirname,resolve,relative,sep} from "node:path";
import {fileURLToPath} from "node:url";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"../../..");
const source=resolve(process.env.P06_RO_SOURCE??"");
const out=resolve(process.argv[2]??"");
const temp=resolve(process.env.RUNNER_TEMP??"");
const inside=(p,dir)=>p.startsWith(dir+sep);
if(!process.env.RUNNER_TEMP||!process.env.P06_RO_SOURCE||!process.argv[2]||!inside(source,temp)||!inside(out,temp)||!out.endsWith("/index.js"))throw Error("P06_BUNDLE_PATH");
const readJson=p=>JSON.parse(readFileSync(p,"utf8"));
const lock=readJson(resolve(source,"deno.lock"));
const npmRoot=resolve(root,"node_modules"),driverRoot=resolve(root,"scripts/qa/persist06-driver/node_modules");
const rootLock=readJson(resolve(root,"package-lock.json")).packages,driverLock=readJson(resolve(root,"scripts/qa/persist06-driver/package-lock.json")).packages;
if(version!=="0.25.12"||rootLock["node_modules/esbuild"]?.version!==version)throw Error("P06_ESBUILD_VERSION");
const allowed=new Map();
for(const [id,info] of Object.entries(lock.npm)){
 const split=id.lastIndexOf("@"),name=id.slice(0,split),v=id.slice(split+1);
 const base=name==="postgres"?driverRoot:npmRoot;
 const entry=(name==="postgres"?driverLock:rootLock)["node_modules/"+name];
 const dir=realpathSync(resolve(base,name));
 const installed=readJson(resolve(dir,"package.json"));
 if(!entry||entry.version!==v||entry.integrity!==info.integrity||installed.version!==v||installed.name!==name)throw Error("P06_DEPENDENCY_LOCK_MISMATCH "+name);
 allowed.set(dir,id);
}
const result=await build({
 absWorkingDir:source,entryPoints:["index.ts"],outfile:out,write:false,bundle:true,metafile:true,
 platform:"node",format:"esm",target:"es2022",mainFields:["main","module"],conditions:["node"],
 nodePaths:[npmRoot,driverRoot],legalComments:"inline",sourcemap:false,logLevel:"warning",
 banner:{js:'import { createRequire as __p06CreateRequire } from "node:module"; import { Buffer } from "node:buffer"; import process from "node:process"; import { setImmediate, clearImmediate } from "node:timers"; const require = __p06CreateRequire(import.meta.url);'},
 plugins:[{name:"p06-runtime-builtins",setup(b){
  b.onResolve({filter:/^[^./]/},args=>{
   if(isBuiltin(args.path))return {path:args.path.startsWith("node:")?args.path:"node:"+args.path,external:true};
   return undefined;
  });
 }}]
});
const used=new Set();
for(const input of Object.keys(result.metafile.inputs)){
 const path=realpathSync(resolve(source,input));
 if(inside(path,source))continue;
 const hit=[...allowed].find(([dir])=>inside(path,dir));
 if(!hit)throw Error("P06_BUNDLE_UNAPPROVED_INPUT "+input);
 used.add(hit[1]);
}
for(const output of Object.values(result.metafile.outputs))for(const imp of output.imports??[])if(!imp.external||!imp.path.startsWith("node:")||!isBuiltin(imp.path))throw Error("P06_BUNDLE_EXTERNAL_IMPORT "+imp.path);
if(!used.has("@supabase/supabase-js@2.110.8")||!used.has("postgres@3.4.7")||!used.has("tslib@2.8.1"))throw Error("P06_BUNDLE_DEPENDENCY_COVERAGE");
if(result.outputFiles.length!==1)throw Error("P06_BUNDLE_FILE_COUNT");
writeFileSync(out,result.outputFiles[0].contents);
console.log("P06_ESBUILD_LOCK_PASS "+version+" packages="+[...used].sort().join(","));
