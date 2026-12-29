-- Ensayo P06 real con claves de ensayo, HMAC y admisiones inventadas.
-- La base completa es desechable; ningún endpoint ni credencial alojada se usa.
\set ON_ERROR_STOP on
do $$ begin if current_database()<>'net09_ro_disposable' or current_setting('net09.local_test',true) is distinct from 'yes' or inet_server_addr() is distinct from '127.0.0.1'::inet then raise exception 'NET09_LOCAL_ONLY';end if;end $$;
insert into auth.users(id) values('00000000-0000-4000-8000-000000000031'),('00000000-0000-4000-8000-000000000032');
insert into auth.sessions(id,user_id) values('90000000-0000-4000-8000-000000000031','00000000-0000-4000-8000-000000000031'),('90000000-0000-4000-8000-000000000032','00000000-0000-4000-8000-000000000032');
update public.profiles set role='net09_viewer',is_active=true where id='00000000-0000-4000-8000-000000000031';
update public.profiles set role='administrator',is_active=true where id='00000000-0000-4000-8000-000000000032';
insert into persist06_cloud_identity.profiles(id,is_active,role) values('40000000-0000-4000-8000-000000000031',true,'net09_viewer'),('40000000-0000-4000-8000-000000000032',true,'administrator');
insert into persist06_cloud_gate.actor_bindings(auth_actor,principal_id,expires_at) values('00000000-0000-4000-8000-000000000031','40000000-0000-4000-8000-000000000031',now()+interval '1 hour'),('00000000-0000-4000-8000-000000000032','40000000-0000-4000-8000-000000000032',now()+interval '1 hour');
insert into persist06_cloud_gate.admissions(actor,session_id,expires_at) values('00000000-0000-4000-8000-000000000031','90000000-0000-4000-8000-000000000031',now()+interval '1 hour'),('00000000-0000-4000-8000-000000000032','90000000-0000-4000-8000-000000000032',now()+interval '1 hour');
insert into persist06_cloud_gate.write_admissions(actor,session_id,module,expires_at) values('00000000-0000-4000-8000-000000000031','90000000-0000-4000-8000-000000000031','RECEPTION',now()+interval '1 hour'),('00000000-0000-4000-8000-000000000032','90000000-0000-4000-8000-000000000032','RECEPTION',now()+interval '1 hour');
update persist06_cloud_gate.control set enabled=true,expires_at=now()+interval '1 hour' where singleton;
update persist06_cloud_gate.write_control set enabled=true,expires_at=now()+interval '1 hour' where singleton;
update persist06_cloud_gate.evidence_control set enabled=true,expires_at=now()+interval '1 hour' where singleton;
insert into persist06_cloud_gate.signing_key values(true,decode(repeat('01',32),'hex'));
insert into persist06_cloud_gate.write_signing_key values(true,decode(repeat('01',32),'hex'));
insert into persist06_cloud_gate.evidence_signing_key values(true,decode(repeat('01',32),'hex'));
create function public.f3c2_sign(d text,a uuid,s uuid,m text,op text,k uuid,expiry bigint,body text) returns text language sql security definer set search_path='' as $$select encode(extensions.hmac(convert_to(d||':'||a::text||':'||s::text||':'||m||':'||op||':'||k::text||':'||expiry::text||':'||body,'UTF8'),decode(repeat('01',32),'hex'),'sha256'),'hex')$$;
grant usage on schema public,persist06_cloud_gate to aveliza_p06_cloud_ro,aveliza_p06_cloud_rw,aveliza_p06_cloud_evidence;
grant execute on function persist06_cloud_gate.verify_admitted_session(uuid,uuid,text,text,uuid,text,bigint,text) to aveliza_p06_cloud_ro;
grant execute on function persist06_cloud_gate.verify_write_session(uuid,uuid,text,text,uuid,text,bigint,text) to aveliza_p06_cloud_rw;
grant execute on function persist06_cloud_gate.verify_evidence_session(uuid,uuid,text,text,uuid,text,bigint,text) to aveliza_p06_cloud_evidence;
-- Conceder directamente a los roles de ensayo permite probar el verificador
-- exacto sin fingir la firma ni la admisión. Es una concesión solo desechable.
begin read only;
set local session authorization aveliza_p06_cloud_ro;
do $$ declare n int; a uuid;s uuid;k uuid:='50000000-0000-4000-8000-000000000001';e bigint:=floor(extract(epoch from clock_timestamp()))::bigint+20;sig text;ok boolean;begin
 for n in 31..32 loop a:=('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid;s:=('90000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid;perform set_config('request.jwt.claims',json_build_object('sub',a)::text,true);sig:=public.f3c2_sign('P06B-v1',a,s,'RECEPTION','READ',k,e,'{}');ok:=persist06_cloud_gate.verify_admitted_session(a,s,'RECEPTION','READ',k,'{}',e,sig);if ok is distinct from (n=32) then raise exception 'F3C2_P06_READ_%',n;end if;end loop;
end $$;
rollback;
begin;
set local session authorization aveliza_p06_cloud_rw;
do $$ declare n int;a uuid;s uuid;k uuid:='50000000-0000-4000-8000-000000000002';e bigint:=floor(extract(epoch from clock_timestamp()))::bigint+20;sig text;ok boolean;begin
 for n in 31..32 loop a:=('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid;s:=('90000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid;perform set_config('request.jwt.claims',json_build_object('sub',a)::text,true);sig:=public.f3c2_sign('P06W-v1',a,s,'RECEPTION','RECEIVE',k,e,'{}');ok:=persist06_cloud_gate.verify_write_session(a,s,'RECEPTION','RECEIVE',k,'{}',e,sig);if ok is distinct from (n=32) then raise exception 'F3C2_P06_WRITE_%',n;end if;end loop;
end $$;
rollback;
begin;
set local session authorization aveliza_p06_cloud_evidence;
do $$ declare n int;a uuid;s uuid;k uuid:='50000000-0000-4000-8000-000000000003';e bigint:=floor(extract(epoch from clock_timestamp()))::bigint+20;sig text;ok boolean;begin
 for n in 31..32 loop a:=('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid;s:=('90000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid;perform set_config('request.jwt.claims',json_build_object('sub',a)::text,true);sig:=public.f3c2_sign('P06E-v1',a,s,'RECEPTION','INIT',k,e,'{}');ok:=persist06_cloud_gate.verify_evidence_session(a,s,'RECEPTION','INIT',k,'{}',e,sig);if ok is distinct from (n=32) then raise exception 'F3C2_P06_EVIDENCE_%',n;end if;end loop;
end $$;
rollback;
select 'F3C2 P06 signed identity guards PASS' as result;
