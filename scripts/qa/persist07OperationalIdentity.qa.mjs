// P07.1.4: live UUID + matching T2 load/duty + operation-specific P06 grants.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
if(process.env.PGHOST!=="127.0.0.1"||process.env.PGDATABASE!=="aveliza_persist06_disposable"||process.env.SUPABASE_DB_URL||process.env.DATABASE_URL)throw Error("P07_LINK_WRONG_ENVIRONMENT");
const q=x=>"'"+String(x).replaceAll("'","''")+"'",vals=(...v)=>v.map(q).join(",");
const sql=s=>execFileSync("psql",["-X","-v","ON_ERROR_STOP=1","-Atq","-c",s],{encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
assert.equal(sql("select current_database()"),"aveliza_persist06_disposable");
const u=n=>"b0714000-0000-4000-8000-"+String(n).padStart(12,"0");
const admin=u(1),driver=u(2),other=u(3),foreign=u(4),sa=u(5),sd=u(6),so=u(7),sf=u(8),fleet=u(9),dr=u(10),fa=u(11),load=u(12),bucket=u(13),demand=u(14),assignment=u(15),reservation=u(16),route=u(17),stop=u(18),line=u(19),rk=u(20);
const G="persist06_cloud_gate",I="persist06_cloud_identity",N="persist06_cloud_inventory",O="persist06_cloud_ops";
const claims=(a,s,more={})=>({sub:a,session_id:s,role:"authenticated",aud:"authenticated",is_anonymous:false,exp:Math.floor(Date.now()/1000)+300,...more});
const ac=claims(admin,sa),dc=claims(driver,sd),oc=claims(other,so),fc=claims(foreign,sf);
const req=(mode,call,t)=>JSON.parse(sql("begin "+mode+"; set local session authorization authenticator; set local role authenticated; set local \"request.jwt.claims\" to "+q(JSON.stringify(t))+"; set local \"request.jwt.claim.sub\" to "+q(t.sub)+"; select coalesce("+call+",'null'::jsonb); commit;"));
const rpc=(module,channel,op,p,k,t)=>req(channel==="read"?"read only":"read write","public.p07_review_"+module+"_"+channel+"("+q(op)+","+q(JSON.stringify(p))+"::jsonb,"+q(k)+"::uuid)",t);
const permissions=(op,p,k,t=ac)=>req("read write","public.p07_review_permission_command("+q(op)+","+q(JSON.stringify(p))+"::jsonb,"+q(k)+"::uuid)",t);
const deny=(f,re=/P07_DENIED|P07_IDENTITY_DENIED|P06C_FORBIDDEN|P06D_FORBIDDEN|P06_FORBIDDEN|P06R_FORBIDDEN|permission denied/)=>assert.throws(f,e=>re.test(String(e.stderr??e.message)));
const dispatch=(t=ac)=>rpc("dispatch","read","SNAPSHOT",{load_id:load},rk,t);
const reparto=(t=dc)=>rpc("reparto","read","SNAPSHOT",{route_id:route},rk,t);
const receipt=(module,k,t)=>rpc(module,"read","READ",{},k,t);
const prep=(schema,fn,op,p,k)=>sql("set role aveliza_p06_cloud_writer; select "+schema+"."+fn+"("+q(admin)+","+q(op)+","+q(JSON.stringify(p))+"::jsonb,"+q(k)+")");
assert.equal(sql("select has_function_privilege('authenticated','persist07_identity_review.live_load(uuid,uuid,boolean)','EXECUTE')"),"f");
assert.equal(sql("select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname like 'persist06_cloud_%' and c.relkind='r' and c.relrowsecurity and c.relforcerowsecurity"),"56");
try{
 sql("insert into public.profiles(id,is_active,role) values("+vals(admin,true,"administrator")+"),("+vals(driver,true,"driver")+"),("+vals(other,true,"administrator")+"),("+vals(foreign,true,"administrator")+"); insert into auth.sessions(id,user_id,not_after) values("+vals(sa,admin)+",null),("+vals(sd,driver)+",null),("+vals(so,other)+",null),("+vals(sf,foreign)+",null); insert into public.fleet_units(id,status) values("+vals(fleet,"active")+"); insert into public.drivers(id,profile_id,status) values("+vals(dr,driver,"active")+"); insert into public.driver_fleet_assignments(id,driver_id,fleet_unit_id,start_date) values("+vals(fa,dr,fleet)+",current_date)");
 sql("insert into "+I+".profiles(id,is_active,role) values("+vals(admin,true,"administrator")+"),("+vals(driver,true,"driver")+"),("+vals(other,true,"administrator")+"); insert into "+I+".fleet_units(id,status) values("+vals(fleet,"active")+"); insert into "+I+".drivers(id,profile_id,status) values("+vals(dr,driver,"active")+"); insert into "+I+".driver_fleet_assignments(id,driver_id,fleet_unit_id,start_date) values("+vals(fa,dr,fleet)+",current_date); insert into "+N+".operational_duties(profile_id,duty_code) values("+vals(driver,"CHOFER")+")");
 sql("insert into "+N+".loads(id,fleet_unit_id,assigned_driver_profile_id) values("+vals(load,fleet,driver)+"); insert into "+O+".loads(id,capacity_jabas,capacity_revision) values("+q(load)+",4,'P07-LINK'); insert into "+O+".grants(actor,load_id,operation) values("+vals(admin,load,"READ")+"),("+vals(admin,load,"ASSIGN")+"); insert into "+N+".inventory_buckets(id,scope_id,location_id,zone,lot_ref,product_ref,unit,physical_qty) values("+vals(bucket,"SYNTHETIC_QA","P07-LINK","STOCK","P07-LINK-LOT","QA-P","JABAS")+",4); insert into "+N+".inventory_demands(id,external_order_id,external_line_id,product_ref,unit,pending_qty) values("+vals(demand,"P07-LINK-O","L1","QA-P","JABAS")+",4); insert into "+O+".demand_sources values("+vals(demand,"P07-LINK-R1")+"); insert into "+O+".dispatch_offers values("+vals(load,demand,bucket)+")");
 deny(dispatch);
 sql("update "+G+".control set enabled=true,expires_at=clock_timestamp()+interval '10 minutes'; update "+G+".write_control set enabled=true,expires_at=clock_timestamp()+interval '10 minutes'");
 deny(dispatch); // P06 fixture alone is not a T2 authoritative load.
 sql("insert into t2.loads(id,fleet_unit_id,assigned_driver_profile_id,created_by) values("+vals(load,fleet,driver,admin)+")");
 assert.equal(dispatch().capacity,4);
 deny(()=>dispatch(oc));deny(()=>dispatch(dc));
 // A historical binding cannot substitute a foreign real UUID for the domain actor.
 sql("insert into "+G+".actor_bindings(auth_actor,principal_id,expires_at) values("+vals(foreign,admin)+",clock_timestamp()+interval '10 minutes')");
 deny(()=>dispatch(fc));
 sql("delete from "+G+".actor_bindings where auth_actor="+q(foreign));
 sql("update t2.loads set assigned_driver_profile_id="+q(other)+" where id="+q(load));deny(dispatch);
 sql("update t2.loads set assigned_driver_profile_id="+q(driver)+" where id="+q(load));
 const assign={load_id:load,assignment_id:assignment,reservation_id:reservation,expected_load_version:0,capacity_revision:"P07-LINK",lines:[{demand_id:demand,bucket_id:bucket,quantity:4,expected_demand_version:0,expected_bucket_version:0,source_revision:"P07-LINK-R1"}]};
 assert.equal(rpc("dispatch","write","ASSIGN",assign,u(21),ac).ok,true);
 assert.equal(receipt("dispatch",u(21),ac).request_key,u(21));
 assert.equal(sql("select actor from "+O+".receipts where request_key="+q(u(21))),admin);
 assert.equal(rpc("dispatch","write","ASSIGN",assign,u(21),ac).replayed,true);
 sql("update t2.loads set assigned_driver_profile_id="+q(other)+" where id="+q(load));assert.equal(receipt("dispatch",u(21),ac),null);
 sql("update t2.loads set assigned_driver_profile_id="+q(driver)+" where id="+q(load));
 prep(N,"private_inventory_command","AUTHORIZE",{reservation_id:reservation,expected_version:1},u(22));
 prep(N,"private_inventory_command","DEPART",{reservation_id:reservation,expected_version:2},u(23));
 sql("update "+O+".loads set state='LOCKED' where id="+q(load)+"; insert into "+O+".route_runs(id,load_id,driver_id) values("+vals(route,load,driver)+"); insert into "+O+".route_stops(id,route_id,order_ref,customer_ref,planned_sequence) values("+vals(stop,route,"P07-LINK-O","P07-C")+",1); insert into "+O+".route_lines(id,stop_id,assignment_id,reservation_id,demand_id,bucket_id) values("+vals(line,stop,assignment,reservation,demand,bucket)+"); insert into "+O+".route_grants(actor,route_id,operation) values("+vals(driver,route,"READ")+"),("+vals(driver,route,"ARRIVE")+")");
 deny(reparto); // Private P06 driver duty alone is not enough.
 const duty=permissions("duty.assign",{profile_id:driver,duty_code:"CHOFER"},u(24)).duty_id;
 assert.equal(permissions("grant",{profile_id:driver,load_id:load,action_code:"transfer.record"},u(25)).ok,true);
 assert.equal(reparto().version,0);
 assert.equal(reparto().permissions.deliver,false); // transfer.record != DELIVER.
 const arrival={route_id:route,stop_id:stop,expected_route_version:0,source:"AUTO",observed_at:"2026-11-25T14:00:00Z"};
 assert.equal(rpc("reparto","write","ARRIVE",arrival,u(26),dc).ok,true);
 assert.equal(sql("select actor from "+O+".route_events where request_key="+q(u(26))),driver);
 const delivery={route_id:route,stop_id:stop,line_id:line,unit:"JABAS",expected_route_version:1,expected_line_version:0,quantity:4,outcome:"ENTREGADO"};
 deny(()=>rpc("reparto","write","DELIVER",delivery,u(27),dc));
 sql("insert into "+O+".route_grants(actor,route_id,operation) values("+vals(driver,route,"DELIVER")+")");
 assert.equal(rpc("reparto","write","DELIVER",delivery,u(27),dc).ok,true);
 assert.equal(reparto().lines[0].available,0);assert.equal(receipt("reparto",u(27),dc).request_key,u(27));
 sql("update public.driver_fleet_assignments set end_date=current_date where id="+q(fa));
 deny(reparto);assert.equal(receipt("reparto",u(27),dc),null);
 sql("update public.driver_fleet_assignments set end_date=null where id="+q(fa));
 assert.equal(reparto().version,2);
 assert.equal(permissions("duty.revoke",{duty_id:duty,reason:"fixture revocation"},u(28)).ok,true);
 deny(reparto);assert.equal(receipt("reparto",u(27),dc),null);
 // Lot-specific receipt access is based on real UUID and live profile, not load grants.
 const lot="81000000-0000-4000-8000-000000000001";
 sql("insert into "+O+".reception_grants(actor,lot_id,operation) values("+vals(admin,lot,"READ")+")");
 assert.equal(rpc("reception","read","SNAPSHOT",{lot_id:lot},u(29),ac).physical,2);
 deny(()=>rpc("reception","read","SNAPSHOT",{lot_id:lot},u(29),oc));
 sql("update public.profiles set role='buyer' where id="+q(admin));deny(dispatch);
 sql("update public.profiles set role='administrator' where id="+q(admin)+"; delete from auth.sessions where id="+q(sa));deny(dispatch);
 assert.equal(sql("select count(*) from "+G+".actor_bindings where auth_actor in ("+vals(admin,driver,other,foreign)+")"),"0");
 assert.equal(sql("select count(*) from "+G+".admissions where actor in ("+vals(admin,driver,other,foreign)+")"),"0");
 console.log("P07_OPERATIONAL_IDENTITY_PASS: real UUID fixture, exact load binding, independent domain grants, live duty/fleet revocation, receipt isolation, no session admission");
}finally{
 sql("update "+G+".write_control set enabled=false,expires_at=clock_timestamp(); update "+G+".control set enabled=false,expires_at=clock_timestamp(); delete from "+G+".actor_bindings where auth_actor="+q(foreign)+"; delete from auth.sessions where id in ("+vals(sa,sd,so,sf)+")");
}
