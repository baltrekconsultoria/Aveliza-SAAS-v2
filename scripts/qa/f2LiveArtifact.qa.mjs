import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
const root=resolve(process.argv[2]??'dist/f2-live');
const names=await readdir(root);
assert.ok(names.includes('index.html')&&names.includes('_headers')&&names.includes('_redirects'));
const html=await readFile(join(root,'index.html'),'utf8'),headers=await readFile(join(root,'_headers'),'utf8');
assert.match(html,/src="\/assets\/[^" ]+\.js"/);assert.match(headers,/connect-src https:\/\/tvwjtuotawpamkgtiote\.supabase\.co/);
assert.doesNotMatch(headers,/unsafe-inline|unsafe-eval|connect-src \*/);
assert.match(headers,/(?:^|\n)\/\s*\n\s+Cache-Control: no-store/);
const files=await readdir(join(root,'assets'));let code='';
for(const file of files){assert.ok(!/\.map$|\.env/i.test(file));if(file.endsWith('.js'))code+=await readFile(join(root,'assets',file),'utf8');}
assert.ok(code.includes('p07-verified-order-read')&&code.includes('t1_ro_routes_by_date_v1'));
assert.ok(!code.includes('p07_sales_orders_read')&&!code.includes('p07_sales_candidates_read')&&!code.includes('p07-stock-report-read'),'Unscoped readers must not be included in this evaluation');
assert.ok(!/sb_secret_[A-Za-z0-9_-]{20,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(code),'F2_LIVE_SECRET_PATTERN');
assert.ok(!/MOCK-PED-00[1-9]|Cliente demostración Norte|Proveedor demo A/.test(code),'F2_LIVE_FIXTURE_BUNDLE');
for(const token of code.match(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g)??[]){try{const payload=JSON.parse(Buffer.from(token.split('.')[1],'base64url'));assert.notEqual(payload.role,'service_role');}catch(e){if(e?.code==='ERR_ASSERTION')throw e;}}
console.log('F2_LIVE_ARTIFACT_PASS: entry, CSP, read RPCs and privileged-key scan');
