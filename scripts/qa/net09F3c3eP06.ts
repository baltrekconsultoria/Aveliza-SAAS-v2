// El bundle exacto permanece fuera de Git. Ejecutar con --deny-net y valores sintéticos.
const bundle=Deno.args[0];if(!bundle||Deno.env.get('NET09_EDGE_LOCAL')!=='yes')throw Error('LOCAL_ONLY');
const bytes=await Deno.readFile(bundle);const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
if(hash!=='10be430c3be9eff67a31fc83a7400f98a288aae4ab43920ec93cfde5783008d3')throw Error('P06_HASH');
const env:Record<string,string>={P06_QA_READ_ENABLED:'1',P06_QA_WRITE_ENABLED:'1',P06_QA_PROJECT_URL:'https://tvwjtuotawpamkgtiote.supabase.co',P06_QA_ORIGINS:'https://qa.example.invalid',P06_QA_RO_DB_URL:'postgresql://aveliza_p06_cloud_ro.tvwjtuotawpamkgtiote:synthetic@aws-1-us-west-2.pooler.supabase.com:5432/postgres?sslmode=verify-full',P06_QA_DB_CA_PEM:'-----BEGIN CERTIFICATE-----\nQUJDRA==\n-----END CERTIFICATE-----',P06_QA_RO_HMAC_HEX:'11'.repeat(32),P06_QA_PUBLISHABLE_KEY:'sb_publishable_synthetic'};
for(const [k,v] of Object.entries(env))Deno.env.set(k,v);
let handler:((r:Request)=>Promise<Response>)|undefined;
// Deno.serve se intercepta; no se abre puerto ni se llama una función remota.
(Deno as unknown as {serve:unknown}).serve=(h:typeof handler)=>{handler=h};
await import(new URL('file:///'+bundle.replaceAll('\\','/')).href);
if(!handler)throw Error('P06_HANDLER_MISSING');
for(const root of ['/persist06-qa','/functions/v1/persist06-qa']){
 const r=await handler(new Request('http://offline.invalid'+root+'/write',{method:'POST'}));const body=await r.json();if(r.status!==404||body.code!=='PILOT_DISABLED')throw Error('P06_WRITE_REACHABLE');
 const read=await handler(new Request('http://offline.invalid'+root+'/read',{method:'POST',headers:{Origin:'https://qa.example.invalid'}}));if(read.status===503)throw Error('P06_RUNTIME_NOT_CONFIGURED');
}
console.log('F3C3E_P06_EXACT_BUNDLE_WRITE_DISABLED_PASS');
