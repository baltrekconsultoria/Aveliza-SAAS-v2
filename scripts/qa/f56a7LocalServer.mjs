// Local-only synthetic bridge to F56 PostgreSQL fixture. Never used by connected app.
import {createServer} from 'node:http';
import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
const psql=process.env.F56_QA_PSQL||'psql', root=resolve(process.argv[2]||'');
if(!process.argv[2])throw Error('Pass the isolated demo build directory');
const base=['-h','127.0.0.1','-p','58492','-U','f56_local','-d','f56a7qa','-X','-v','ON_ERROR_STOP=1','-Atq'];
function sql(query){return execFileSync(psql,[...base,'-c',query],{encoding:'utf8',timeout:10000,stdio:['ignore','pipe','pipe']}).trim();}
if(sql("select current_database()||':'||current_setting('port')||':'||(select count(*) from public.f56a7_qa_marker)")!=='f56a7qa:58492:1')throw Error('Isolated F56 QA fixture required');
const claims='{"role":"authenticated","aud":"authenticated","is_anonymous":false,"sub":"00000000-0000-0000-0000-000000000001","session_id":"70000000-0000-0000-0000-000000000001","exp":4102444800}';
const functions={captures_save:"public.f56a9_qa_save_captures((j->>'p_day')::date,(j->>'p_program')::uuid,j->'p_events')",captures_list:"public.f56a9_qa_list_captures((j->>'p_day')::date,(j->>'p_program')::uuid)",save:"public.f56a8_qa_save((j->>'p_request')::uuid,(j->>'p_day')::date,j->'p_items')",receipt:"f56_planning.authorized_read_receipt((j->>'p_request')::uuid,(j->>'p_day')::date)",load:"f56_planning.authorized_read_program((j->>'p_day')::date,(j->>'p_program')::uuid)"};
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml'};
createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,'http://127.0.0.1:4186').pathname;
  if(path.startsWith('/__f56qa/')){
   const op=path.slice('/__f56qa/'.length);if(req.method!=='POST'||req.headers.origin!=='http://127.0.0.1:4186'||!Object.hasOwn(functions,op)){res.writeHead(403).end();return;}
   let body='';for await(const chunk of req){body+=chunk;if(body.length>64000)throw Error('body too large');}
   const data=JSON.parse(body);if(data.p_day!=='2026-01-01')throw Error('day');
   const b64=Buffer.from(JSON.stringify(data),'utf8').toString('base64');
   const q=`set session authorization authenticator; set role authenticated; select set_config('request.jwt.claims','${claims}',false); with input as (select convert_from(decode('${b64}','base64'),'UTF8')::jsonb j) select ${functions[op]} from input;`;
   let output;try{output=sql(q)}catch(error){const msg=String(error.stderr||'');res.writeHead(/stale_revision|qa.stale_source|qa.stale_capacity/.test(msg)?409:/qa.accumulated_limit|qa.incompatible_or_stale|qa.unit_not_accredited|qa.simulated_captures_protected|qa.capture_id_conflict|qa.assignment_missing|qa.capture_component_mismatch/.test(msg)?422:/scope_denied|identity_denied|destination_denied/.test(msg)?403:500).end('{}');return;}
   const lines=output.split('\n');const result=JSON.parse(lines.at(-1));res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(result));return;
  }
  if(req.method!=='GET'){res.writeHead(405).end();return;}
  const filename=resolve(root,'.'+(path==='/'?'/f2-live22-demo.html':path));if(!filename.startsWith(root+sep)){res.writeHead(403).end();return;}
  const data=await readFile(filename);res.writeHead(200,{'Content-Type':mime[extname(filename)]||'application/octet-stream','Cache-Control':'no-store'}).end(data);
 }catch{res.writeHead(500).end();}
}).listen(4186,'127.0.0.1',()=>console.log('F56A7 QA: http://127.0.0.1:4186/ — fixture synthetic only'));
