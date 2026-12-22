// AVZ-ENTREGA-01: the real application screens against the local synthetic stack. Real Auth, PostgREST and SQL;
// only the SharePoint order reader (two edge functions) is synthetic, because SharePoint is an external source.
import {randomUUID} from 'node:crypto';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {createServer} from 'vite';

const PORT=Number(process.env.DES_DEMO_PORT??5190);
const line=(id,product,bird,quantity,male,female)=>({id,product_name:product,unit:'JABAS',quantity,male_quantity:male,female_quantity:female,presale_quantity:null,supplier_name:null,bird_type:bird});
const order=(id,customer,zone,lines,day)=>({id,display_label:'QA-'+id,customer_name:customer,zone,customer_phone:null,sales_status:'Confirmado',delivery_date:day,delivery_date_status:'available',lines});

export async function serve({psql,sign,authUrl,restUrl,password,email,uid,day,SITE,BUCKET}){
 const orders=[order('101','Cliente QA Norte','ATE',[line('1011','Pollo Brasa','Pollo',6,4,2)],day),
  order('102','Cliente QA Centro','ATE',[line('1021','Pollo Carne','Pollo',4,2,2)],day),
  order('103','Cliente QA Sur','ATE',[line('1031','Pollo Brasa','Pollo',3,2,1)],day)];
 psql(`create or replace function public.p07_verified_order_scope_v1(date,text) returns boolean language sql stable as $$select $2 in ('o','101','102','103')$$;
  alter table public.profiles add column if not exists display_name text;
  update public.profiles set role='net09_viewer',display_name='Operador QA';
  grant select on public.profiles to authenticated;
  update f2_eval_private.actor_scope set expires_at=now()+interval '12 hours';
  update f2_eval_private.day_members set expires_at=now()+interval '12 hours';
  update f2_eval_private.supervisor_scope set expires_at=now()+interval '12 hours';
  update t2.inventory_buckets set physical_qty=500 where id='${BUCKET}';
  update t2.inventory_receipts set quantity=500 where business_key='eval-receipt';
  insert into f2_eval_private.des_exit_scope(actor,day,expires_at) values('${uid(2)}','${day}',now()+interval '12 hours') on conflict do nothing;
  notify pgrst,'reload schema';`);
 psql(readFileSync(new URL('./t1.sql',import.meta.url),'utf8').replaceAll('__DAY__',day));
 const service=sign({role:'service_role',aud:'authenticated',exp:Math.floor(Date.now()/1000)+43200});
 const anon=sign({role:'anon',aud:'authenticated',exp:Math.floor(Date.now()/1000)+43200});

 const functions={name:'des-synthetic-order-reader',configureServer(server){server.middlewares.use('/functions/v1',(req,res)=>{
  let text='';req.on('data',c=>text+=c);req.on('end',async()=>{
   const reply=(status,value)=>{res.statusCode=status;res.setHeader('Content-Type','application/json');res.end(JSON.stringify(value));};
   try{
    const token=/^Bearer (\S+)$/.exec(req.headers.authorization??'')?.[1];
    const user=token&&await fetch(authUrl+'/user',{headers:{Authorization:'Bearer '+token}}).then(r=>r.ok?r.json():null);
    if(!user?.id)return reply(401,{code:'unauthorized'});
    const body=JSON.parse(text||'{}'),name=req.url.replace(/^\//,'').split('?')[0];
    if(name==='p07-verified-order-read'){
     if(body.header_id){const found=orders.find(o=>o.id===body.header_id);return found?reply(200,{source:'sharepoint_live',complete:true,consulted_at:new Date().toISOString(),order:found}):reply(404,{code:'not_found'});}
     const same=body.delivery_date===day;
     // The published build reads the authorised numbers first (selective read).
     if(process.env.DES_DEMO_FLAGS==='published')return reply(200,{source:'authorized_order_ids',delivery_date:body.delivery_date,complete_orders:false,coverage:'unverified',pages:1,excluded_dates:0,next_cursor:null,candidates:same?orders.map(o=>({header_id:o.id,sales_status:'unknown'})):[]});
     return reply(200,{source:'sharepoint_date_candidates',complete_orders:false,coverage:'partial',pages:1,excluded_dates:0,next_cursor:null,candidates:same?orders.map(o=>({header_id:o.id,sales_status:'confirmed'})):[]});
    }
    if(name==='f2-order-limits'){
     const found=orders.filter(o=>(body.header_ids??[]).includes(o.id));
     const saved=await fetch(restUrl+'/rpc/f2_eval_record_order_limits',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+service},
      body:JSON.stringify({p_actor:user.id,p_day:body.delivery_date,p_orders:found.map(o=>o.id),p_lines:found.flatMap(o=>o.lines.map(l=>({orderId:o.id,lineId:l.id,unit:l.unit,quantity:l.quantity,male:l.male_quantity,female:l.female_quantity,product:l.product_name,bird:l.bird_type,supplier:l.supplier_name})))})});
     return saved.ok?reply(200,{recorded:found.map(o=>o.id),failed:[]}):reply(502,{code:'record_failed'});
    }
    return reply(404,{code:'not_available_in_local_qa'});
   }catch{return reply(502,{code:'local_qa_error'});}
  });
 });}};

 Object.assign(process.env,{VITE_AUTH_MODE:'supabase',VITE_SUPABASE_URL:`http://127.0.0.1:${PORT}`,VITE_SUPABASE_PUBLISHABLE_KEY:anon,
  VITE_ENABLE_F2_EVAL_PERSISTENCE:'true',VITE_F2_DES_ACTIONS:'true',VITE_F2_T2_MASTERS:'true',VITE_F2_TRUCK_CONFIRM:'true',VITE_F2_ORDER_LIMITS:'true',
  VITE_F2_SEX_REDISTRIBUTION:'true',VITE_F2_CLOSE_WITHOUT_RECEPTION:'true',VITE_F2_CAPTURE_ANNULMENT:'1'});
 // DES_DEMO_FLAGS=published: only the six flags of the published build, to check that new contracts are never called.
 if(process.env.DES_DEMO_FLAGS==='published'){for(const name of ['VITE_F2_DES_ACTIONS','VITE_F2_T2_MASTERS','VITE_F2_TRUCK_CONFIRM'])delete process.env[name];process.env.VITE_ENABLE_P07_SELECTIVE_READ='true';}
 const proxy=target=>({target,changeOrigin:true,rewrite:p=>p.replace(/^\/(auth|rest)\/v1/,'')});
 const vite=await createServer({configFile:'vite.t1-local.config.ts',envDir:false,server:{host:'127.0.0.1',port:PORT,strictPort:true,proxy:{'/auth/v1':proxy(authUrl),'/rest/v1':proxy(restUrl)}},plugins:[functions]});
 await vite.listen();

 // The database administrator accredits a synthetic source for each new assignment (no application role can).
 const provisioned=new Set();
 const accredit=()=>{
  const rows=psql(`select distinct p->>'id' from f2_eval_private.session_current s,jsonb_array_elements(s.payload->'plans') p where s.day='${day}';`).split('\n').filter(id=>/^[\w-]{1,80}$/.test(id));
  for(const id of rows)if(!provisioned.has(id)){
   try{psql(`select f2_eval_private.des_qa_provision_source('${randomUUID()}','${uid(2)}','${day}','${SITE}','${id}','QA:eval',null,'${BUCKET}','eval-receipt','PRODUCT-QA');`);provisioned.add(id);console.log('synthetic source accredited for assignment',id);}
   catch(error){const text=String(error.message);
    // The truck is not confirmed yet: try again on the next pass.
    if(!text.includes('DES_QA_SOURCE_SCOPE')){console.log('source not accredited:',text.slice(-200));provisioned.add(id);}}
  }
 };
 const timer=setInterval(()=>{try{accredit();}catch(error){console.log('stack not answering:',String(error.message).slice(-120));}},4000);

 if(process.env.DES_DEMO_CREDENTIALS)writeFileSync(process.env.DES_DEMO_CREDENTIALS,`${email(2)}\n${password}\n`);
 console.log(`DES_DEMO_READY http://127.0.0.1:${PORT}/scripts/qa/desStack/app.html · day ${day}`);
 await new Promise(done=>{setTimeout(done,Number(process.env.DES_DEMO_MINUTES??60)*60000);process.once('SIGINT',done);process.once('SIGTERM',done);
  // Creating the DES_DEMO_STOP file ends the run and removes the containers.
  if(process.env.DES_DEMO_STOP)setInterval(()=>{if(existsSync(process.env.DES_DEMO_STOP))done();},2000).unref();});
 clearInterval(timer);await vite.close();
}
