// Run in the existing synthetic PG17 fixture with the master candidate installed.
import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
const psql=process.env.PES_PSQL;if(!psql)throw Error('PES_PSQL required');
const run=sql=>new Promise((resolve,reject)=>{const p=spawn(psql,['-X','-q','-t','-A','-v','ON_ERROR_STOP=1','-c',sql],{env:process.env});let out='',err='';p.stdout.on('data',d=>out+=d);p.stderr.on('data',d=>err+=d);p.on('error',reject);p.on('close',code=>resolve({code,out,err}));});
const v='90000000-0000-4000-8000-000000000001',d='91000000-0000-4000-8000-000000000001',site='5a000000-0000-4000-8000-000000000001';
const setup="truncate public.f2_driver_vehicle_assignments; update public.sites set is_active=true; update public.f2_vehicles set status='active' where id='"+v+"'; update public.f2_drivers set status='active' where id='"+d+"'; update public.f2_vehicle_sites set available=true where vehicle_id='"+v+"' and site_id='"+site+"'; update public.f2_driver_sites set available=true where driver_id='"+d+"' and site_id='"+site+"'";
const insert="set session authorization authenticator;set role authenticated;begin;select public.t_claims(1);insert into public.f2_driver_vehicle_assignments(driver_id,vehicle_id,site_id) values('"+d+"','"+v+"','"+site+"');";
const changes=[
 ['VEHICLE_STATUS',"update public.f2_vehicles set status='inactive' where id='"+v+"'"],
 ['DRIVER_STATUS',"update public.f2_drivers set status='inactive' where id='"+d+"'"],
 ['VEHICLE_SITE',"update public.f2_vehicle_sites set available=false where vehicle_id='"+v+"' and site_id='"+site+"'"],
 ['DRIVER_SITE',"update public.f2_driver_sites set available=false where driver_id='"+d+"' and site_id='"+site+"'"]
];
for(const [name,change] of changes){
 assert.equal((await run(setup)).code,0);
 let done=false;const writer=run('begin;'+change+';select pg_sleep(2);commit').then(x=>{done=true;return x});
 await new Promise(r=>setTimeout(r,500));const assignment=await run(insert+'commit');
 assert.equal(done,true,name+' waits for change');assert.notEqual(assignment.code,0);assert.match(assignment.err,/F2_MASTER_NOT_AVAILABLE/);assert.equal((await writer).code,0);
 assert.equal((await run(setup)).code,0);
 const first=run(insert+'select pg_sleep(2);commit');await new Promise(r=>setTimeout(r,500));let changed=false;
 const second=run(change).then(x=>{changed=true;return x});await new Promise(r=>setTimeout(r,500));assert.equal(changed,false,name+' waits for assignment');
 assert.equal((await first).code,0);assert.equal((await second).code,0);console.log('MASTER_AVAILABILITY_RACE_PASS '+name);
}
assert.equal((await run(setup)).code,0);
