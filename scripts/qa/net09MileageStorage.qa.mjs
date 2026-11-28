// Supabase local efímero únicamente; no imprime credenciales ni datos.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
const api=new URL(process.env.API_URL??''),db=new URL(process.env.DB_URL??'');
const service=process.env.SERVICE_ROLE_KEY,anon=process.env.ANON_KEY;
if(api.protocol!=='http:'||api.hostname!=='127.0.0.1'||db.hostname!=='127.0.0.1'||db.pathname!=='/postgres'||!service||!anon||process.env.NET09_LOCAL_STACK!=='yes')throw Error('LOCAL_STACK_REQUIRED');
const sql=(s,url=db.toString())=>execFileSync('psql',[url,'-X','-v','ON_ERROR_STOP=1','-Atq'],{input:s,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim();
const must=(v,s)=>{if(!v)throw Error(s)};
const call=async(path,method,body,token=anon,key=anon,extra={})=>{const r=await fetch(new URL(path,api),{method,headers:{apikey:key,Authorization:`Bearer ${token}`,...extra},...(body===undefined?{}:{body})});let data;try{data=await r.json()}catch{}return {status:r.status,ok:r.ok,data}};
const json=(v)=>JSON.stringify(v), j={'Content-Type':'application/json'}, image={'Content-Type':'image/png'};
const password=`synthetic-${randomBytes(12).toString('hex')}`;let restore=null;
try{
 if(sql("select rolsuper from pg_roles where rolname='postgres'")==='t'){
  const pass=randomBytes(24).toString('hex');sql(`create role net09_mileage_bootstrap login superuser password '${pass}'; alter role postgres nosuperuser createrole createdb replication bypassrls;`);const u=new URL(db);u.username='net09_mileage_bootstrap';u.password=pass;restore=u.toString();
 }
 sql(readFileSync('docs/f2/net09-ro/migracion_revision/20261128011605_net09_ro_integrated_candidate.sql','utf8'));
 const users=[];
 for(const n of ['admin','viewer','driver']){
  const email=`${n}@net09-mileage.example.invalid`;
  const r=await call('/auth/v1/admin/users','POST',json({email,password,email_confirm:true}),service,service,j);
  must(r.ok&&/^[0-9a-f-]{36}$/i.test(r.data?.id??''),'AUTH_CREATE');users.push({id:r.data.id,email});
 }
 sql(`update public.profiles set role='administrator',is_active=true where id='${users[0].id}'; update public.profiles set role='net09_viewer',is_active=true where id='${users[1].id}'; update public.profiles set role='driver',is_active=true where id='${users[2].id}';`);
 const tokens=[];for(const u of users){const r=await call('/auth/v1/token?grant_type=password','POST',json({email:u.email,password}),anon,anon,j);must(r.ok&&r.data?.access_token,'LOGIN');tokens.push(r.data.access_token)}
 const [admin,viewer,driver]=tokens;
 sql(`insert into public.drivers(id,profile_id,full_name,document_number,license_number,license_category,status) values ('16000000-0000-4000-8000-000000000001','${users[1].id}','Synthetic one','SYN-1','SYN-1','QA','active'),('16000000-0000-4000-8000-000000000002','${users[2].id}','Synthetic two','SYN-2','SYN-2','QA','active'); insert into public.fleet_units(id,plate,status,vehicle_type) values ('17000000-0000-4000-8000-000000000001','QA-901','active','truck'),('17000000-0000-4000-8000-000000000002','QA-902','active','truck'); insert into public.fuel_types(id,code,name) values ('18000000-0000-4000-8000-000000000001','net09synthetic','Synthetic'); insert into public.vehicle_mileage_fuel_logs(id,driver_id,fleet_unit_id,log_date,fuel_type_id,created_by_profile_id,recorded_at,odometer_km,fuel_quantity,fuel_unit) values ('19000000-0000-4000-8000-000000000001','16000000-0000-4000-8000-000000000001','17000000-0000-4000-8000-000000000001',current_date,'18000000-0000-4000-8000-000000000001','${users[1].id}',now(),100,10,'liter'),('19000000-0000-4000-8000-000000000002','16000000-0000-4000-8000-000000000002','17000000-0000-4000-8000-000000000002',current_date,'18000000-0000-4000-8000-000000000001','${users[2].id}',now(),100,10,'liter');`);
 const prefix='/storage/v1/object/', bucket='mileage-fuel-evidence/';
 const historical=bucket+'mileage-fuel/17000000-0000-4000-8000-000000000001/19000000-0000-4000-8000-000000000001/odometer.png';
 const own=bucket+'mileage-fuel/17000000-0000-4000-8000-000000000002/19000000-0000-4000-8000-000000000002/odometer.png';
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
 must((await call(prefix+historical,'POST',png,service,service,image)).ok,'SEED');
 must((await call(prefix+own,'POST',png,driver,anon,image)).ok,'DRIVER_UPLOAD');
 must((await call(prefix+'authenticated/'+own,'GET',undefined,driver)).ok,'DRIVER_READ');
 must((await call(prefix+'authenticated/'+historical,'GET',undefined,admin)).ok,'ADMIN_READ');
 must(!(await call(prefix+'authenticated/'+historical,'GET',undefined,viewer)).ok,'VIEWER_READ');
 must(!(await call(prefix+historical.replace('odometer.png','attack.png'),'POST',png,viewer,anon,image)).ok,'VIEWER_UPLOAD');
 must(!(await call(prefix+historical,'PUT',png,viewer,anon,{...image,'x-upsert':'true'})).ok,'VIEWER_UPSERT');
 must(!(await call(prefix+'sign/'+historical,'POST',json({expiresIn:60}),viewer,anon,j)).ok,'VIEWER_SIGN');
 const signed=await call(prefix+'sign/'+own,'POST',json({expiresIn:60}),driver,anon,j);must(signed.ok&&typeof signed.data?.signedURL==='string','DRIVER_SIGN');
 sql(`update public.profiles set role='net09_viewer' where id='${users[2].id}'`);
 const url=signed.data.signedURL;must(url.startsWith('/object/sign/'),'SIGNED_PATH');
 must((await call('/storage/v1'+url,'GET',undefined,anon)).ok,'SIGNED_RESIDUAL');
 must(!(await call(prefix+'sign/'+own,'POST',json({expiresIn:60}),driver,anon,j)).ok,'CONVERTED_SIGN');
 const del=await call(prefix+bucket.slice(0,-1),'DELETE',json({prefixes:[historical.slice(bucket.length)]}),viewer,anon,j);
 must(!(del.data?.length>0),'VIEWER_DELETE');must((await call(prefix+'authenticated/'+historical,'GET',undefined,admin)).ok,'OBJECT_PRESERVED');
 console.log('F3C3 mileage real local Storage PASS');
}catch(e){console.error('F3C3 mileage failed:',/^[A-Z0-9_]+$/.test(e?.message??'')?e.message:'SQL_OR_NETWORK_ERROR');process.exitCode=1}
finally{if(restore)sql('alter role postgres superuser;',restore)}
