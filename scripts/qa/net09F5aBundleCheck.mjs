// Verificación focalizada sobre el build de QA; no acredita el artefacto futuro de producción.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
const root='dist/net09-f5a-synthetic',assets=join(root,'assets');
const modules=readFileSync('dist/net09-f5a-modules.txt','utf8');
assert.doesNotMatch(modules,/src\/(?:qaDemo|.*fixtures?)\/|MockAuthAdapter\.ts|posthog|warehouse.*simulator/i);
assert.match(modules,/net09-mock-auth-disabled/);
const text=readdirSync(assets).filter(x=>x.endsWith('.js')).map(x=>readFileSync(join(assets,x),'utf8')).join('\n');
for(const s of ['t1_ro_routes_by_date_v1','t1_ro_route_detail_v1'])assert.ok(text.includes(s),'MISSING_RPC');
for(const s of ['warehouse_t2_qa_list_contexts','tvwjtuotawpamkgtiote.supabase.co','admin@aveliza.com'])assert.ok(!text.includes(s),'UNEXPECTED_CONTENT');
assert.doesNotMatch(text,/sb_secret_[A-Za-z0-9_-]{16,}/);assert.doesNotMatch(text,/eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/);
const config=readFileSync('docs/f2/net09-ro/netlify.conectado.propuesta.toml','utf8');
for(const v of ['ignore = "exit 0"','Cache-Control = "no-store"','X-Content-Type-Options = "nosniff"','X-Frame-Options = "DENY"','Referrer-Policy = "no-referrer"','X-Robots-Tag = "noindex, nofollow"',"frame-ancestors 'none'","object-src 'none'",'VITE_ENABLE_T2_PRODUCTIVE_RPC = "false"'])assert.ok(config.includes(v),'HEADER_OR_FLAG_MISSING');
assert.doesNotMatch(config,/connect-src[^"\n]*\*/);
console.log('NET09_F5A_SYNTHETIC_BUNDLE_AND_HEADERS_PASS');
