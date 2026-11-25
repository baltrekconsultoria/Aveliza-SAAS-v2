// Deterministic allowlisted source package. No .env, credentials or unrelated app source.
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync} from "node:fs";
import {resolve,dirname,basename,isAbsolute} from "node:path";
import {fileURLToPath} from "node:url";
import {createHash} from "node:crypto";
const root=fileURLToPath(new URL("../../../",import.meta.url));
const hardOff=process.argv[3]==="--hosted-off", readOnly=process.argv[3]==="--hosted-ro";
if(process.argv.length>4||(process.argv[3]&&!hardOff&&!readOnly))throw Error("P06_PACK_UNKNOWN_MODE");
const arg=process.argv[2];if(!arg||!isAbsolute(arg))throw Error("P06_PACK_ABSOLUTE_OUTPUT_REQUIRED");
const out=resolve(arg);
if(out===resolve(root)||out.startsWith(resolve(root)+"/")||existsSync(out))throw Error("P06_PACK_FRESH_EXTERNAL_OUTPUT_REQUIRED");
const inputs=[
  "supabase/functions/_shared/persist06EdgeRuntime.review.ts",
  "supabase/functions/_shared/persist06HostedSqlTransport.review.ts",
  "docs/persist06/persist06DriverTransaction.ts",
  "docs/persist06/persist06HostedAuth.ts",
  "docs/persist06/persist06HostedChannels.ts",
  "docs/persist06/persist06HostedSqlPort.ts",
  "docs/persist06/persist06HostedWriteSqlPort.ts",
  "docs/persist06/persist06HttpBoundary.ts",
  "src/qaPersistence/dispatchContract.ts",
  "src/qaPersistence/operationsContract.ts"
];
const allowed=new Set(inputs.map(p=>resolve(root,p)));
const seen=new Set();
mkdirSync(resolve(out,"lib"),{recursive:true});
const digest=b=>createHash("sha256").update(b).digest("hex");
const files={};
function emit(path,content){if(seen.has(path))throw Error("P06_PACK_COLLISION");seen.add(path);writeFileSync(resolve(out,path),content,{mode:0o644});files[path]=digest(content);}
for(const source of inputs){
 const absolute=resolve(root,source);
 let body=readFileSync(absolute,"utf8");
 body=body.replace(/(from\s+["'])([^"']+)(["'])/g,(_all,open,spec,close)=>{
  if(spec.startsWith(".")){
   const target=resolve(dirname(absolute),spec);
   if(!allowed.has(target))throw Error("P06_PACK_IMPORT_OUTSIDE_ALLOWLIST "+source);
   return open+"./"+basename(target)+close;
  }
  if(spec==="npm:postgres@3.4.7")return open+"postgres"+close;
  if(spec!=="@supabase/supabase-js")throw Error("P06_PACK_EXTERNAL_IMPORT "+source);
  return open+spec+close;
 });
 emit("lib/"+basename(source),body);
}
for(const name of ["index.ts","deno.json","deno.lock"])emit(name,readFileSync(resolve(root,"scripts/qa/persist06-edge/package",name==="index.ts"?(hardOff?"index.hosted-off.ts":readOnly?"index.hosted-ro.ts":name):name)));
const manifest=Object.fromEntries(Object.entries(files).sort(([a],[b])=>a.localeCompare(b)));
writeFileSync(resolve(out,"manifest.sha256"),Object.entries(manifest).map(([p,h])=>h+"  "+p).join("\n")+"\n",{mode:0o644});
console.log("P06_PACK_CREATED: "+Object.keys(manifest).length+" allowlisted files; no secrets");
