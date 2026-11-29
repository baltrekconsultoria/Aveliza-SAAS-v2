// Inspección acotada del build conectado; no imprime contenido ni sustituye la revisión humana.
import {readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
const root = 'dist/t1-local';
function files(dir) { return readdirSync(dir,{withFileTypes:true}).flatMap(x => x.isDirectory() ? files(join(dir,x.name)) : x.isFile() ? [join(dir,x.name)] : []); }
try {
  const names = files(root);
  if (!names.some(x => /t1-read-local\.html$/i.test(x))) throw Error('F5C_HTML_MISSING');
  const body = names.filter(x => /\.(?:js|html|css)$/i.test(x)).map(x => readFileSync(x,'utf8')).join('\n');
  for (const required of ['t1_ro_routes_by_date_v1','t1_ro_route_detail_v1','tvwjtuotawpamkgtiote.supabase.co']) if (!body.includes(required)) throw Error('F5C_EXPECTED_CONTENT_MISSING');
  for (const forbidden of ['warehouse_t2_qa_list_contexts','admin@aveliza.com']) if (body.includes(forbidden)) throw Error('F5C_UNEXPECTED_CONTENT');
  if (/sb_secret_[A-Za-z0-9_-]{16,}/.test(body) || /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/.test(body)) throw Error('F5C_SECRET_PATTERN');
  console.log('F5C_BUNDLE_FOCUSED_SCAN_PASS');
} catch (error) { console.error(/^F5C_[A-Z_]+$/.test(error.message) ? error.message : 'F5C_BUNDLE_SCAN_FAILED'); process.exitCode=1; }
