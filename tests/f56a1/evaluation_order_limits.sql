-- Base desechable y datos sinteticos. Prueba focal de 20261216230000. Ejecutar en una base vacia.
\set ON_ERROR_STOP on
do $$begin
 if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin; end if;
 if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
 if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
 if not exists(select 1 from pg_roles where rolname='authenticator') then create role authenticator nologin; end if;
 if not exists(select 1 from pg_roles where rolname='aveliza_net09_reader') then create role aveliza_net09_reader nologin noinherit; end if;
end$$;
grant authenticated to authenticator;
create schema auth;
create table auth.users(id uuid primary key);
create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
create table public.profiles(id uuid primary key,is_active boolean,role text not null default 'net09_viewer');
create function auth.uid() returns uuid language sql stable as $$select (current_setting('request.jwt.claims',true)::jsonb->>'sub')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select current_setting('request.jwt.claims',true)::jsonb$$;
create function public.p07_verified_order_scope_v1(date,text) returns boolean language sql stable as $$select $2='o'$$;
create schema persist07_sales_api;
create function persist07_sales_api.can_read_orders() returns boolean language sql stable as $$select true$$;
-- Lectura NET09 simulada con el mismo propietario y contrato: la ruta b es Bambues, la e esta excluida.
create schema net09_t1_private;
grant usage on schema net09_t1_private to authenticated,aveliza_net09_reader;
create function net09_t1_private.route_supply(p_route_id uuid,p_line_limit integer) returns jsonb language sql stable security definer set search_path='' as $$
 select case when session_user<>'authenticator' or current_setting('role',true) is distinct from 'authenticated' then null else jsonb_build_object(
  'routeStatus',case when p_route_id='c0000000-0000-4000-8000-000000000001' then 'cancelled' else 'scheduled' end,'routeVersion',case when p_route_id='d0000000-0000-4000-8000-000000000001' then 2 else 1 end,'destinationId',case when p_route_id::text ~ '^[bcd]' then '9f014d6e-6291-42af-881d-5c583944a275' else '65099a37-ad55-464e-a7f8-9d18ba1a1187' end,
  'lines',jsonb_build_array(jsonb_build_object('routeLineId','line-1'))) end$$;
alter function net09_t1_private.route_supply(uuid,integer) owner to aveliza_net09_reader;

\ir ../../supabase/candidates/20261214210028_f2_evaluation_session_persistence.sql
\ir ../../supabase/candidates/20261215170000_f2_evaluation_origin_validation.sql
\ir ../../supabase/candidates/20261215240000_f2_evaluation_physical_capture_and_bambues.sql
\ir ../../supabase/candidates/20261216100000_f2_evaluation_capture_annulment.sql
\ir ../../supabase/candidates/20261216150000_f2_evaluation_operation_records.sql
\ir ../../supabase/candidates/20261216200000_f2_evaluation_supervisor_scope.sql
\ir ../../supabase/candidates/20261216230000_f2_evaluation_order_limits.sql

insert into auth.sessions values ('71000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000001',now()+interval '1 hour');
insert into public.profiles(id,is_active) values ('70000000-0000-4000-8000-000000000001',true);
insert into f2_eval_private.actor_scope(actor,day,expires_at) values ('70000000-0000-4000-8000-000000000001','2026-12-01',now()+interval '1 hour');

create function public.t_save(rev int,n int,p jsonb) returns text language plpgsql as $$
begin
 perform set_config('request.jwt.claims','{"sub":"70000000-0000-4000-8000-000000000001","session_id":"71000000-0000-4000-8000-000000000001","exp":4102444800,"role":"authenticated","aud":"authenticated","is_anonymous":false}',true);
 perform public.f2_eval_session_save('2026-12-01',rev,('72000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,p);
 return 'OK';
exception when others then return sqlerrm;
end$$;
grant execute on function public.t_save(int,int,jsonb) to authenticated; grant usage on schema public to service_role;
create table public.results(k text,v text); grant insert on public.results to authenticated;
create function public.p(plans text,cells text default '[]') returns jsonb language sql as $$
 select jsonb_build_object('plans',plans::jsonb,'history','[]'::jsonb,'trailers','[]'::jsonb,'origins','[]'::jsonb,'captures','[]'::jsonb,'gridDistribution',jsonb_build_object('cells',cells::jsonb,'sequence','[]'::jsonb))$$;
grant execute on function public.p(text,text) to authenticated;

-- Sesion guardada antes de instalar la regla: se conserva sin exigir referencia a lo que no cambia.
alter table f2_eval_private.session_current disable trigger f2_eval_order_limits;
set session authorization authenticator; set role authenticated;
insert into public.results select '00_previa',public.t_save(0,1,public.p('[{"id":"v","orderId":"o","lineId":"viejo","crates":9}]'));
reset role; reset session authorization;
alter table f2_eval_private.session_current enable trigger f2_eval_order_limits;

set session authorization authenticator; set role authenticated;
insert into public.results select '01_sin_referencia',public.t_save(1,2,public.p('[{"id":"v","orderId":"o","lineId":"viejo","crates":9},{"id":"a","orderId":"o","lineId":"l","crates":2,"male":2,"female":0}]'));
do $$begin
 begin perform public.f2_eval_record_order_limits('70000000-0000-4000-8000-000000000001','2026-12-01','[]','[]'); raise exception 'EVAL_LIMITS_EXPOSED'; exception when insufficient_privilege then null; end;
end$$;
reset role; reset session authorization;
set role service_role;
select public.f2_eval_record_order_limits('70000000-0000-4000-8000-000000000001','2026-12-01','["o"]','[{"orderId":"o","lineId":"l","unit":"JABAS","male":3,"female":2,"quantity":null},{"orderId":"o","lineId":"g","unit":"UND","quantity":13,"product":"Gallina Doble"},{"orderId":"o","lineId":"x","unit":"JABAS","male":3,"female":2,"quantity":5},{"orderId":"o","lineId":"z","unit":"JABAS"},{"orderId":"o","lineId":"u","unit":"UND","male":10,"female":0}]');
reset role;
set session authorization authenticator; set role authenticated;
insert into public.results select '02_dentro',public.t_save(1,3,public.p('[{"id":"v","orderId":"o","lineId":"viejo","crates":9},{"id":"a","orderId":"o","lineId":"l","crates":3,"male":3,"female":0}]','[{"orderId":"o","lineId":"l","supplier":"S","part":"male","amount":3}]'));
insert into public.results select '03_excede_macho',public.t_save(2,4,public.p('[{"id":"v","orderId":"o","lineId":"viejo","crates":9},{"id":"a","orderId":"o","lineId":"l","crates":4,"male":4,"female":0}]'));
insert into public.results select '04_excede_total',public.t_save(2,5,public.p('[{"id":"v","orderId":"o","lineId":"viejo","crates":9},{"id":"a","orderId":"o","lineId":"l","crates":3,"male":3,"female":0},{"id":"b","orderId":"o","lineId":"l","crates":3}]'));
insert into public.results select '05_gallinas',public.t_save(2,6,public.p('[{"id":"v","orderId":"o","lineId":"viejo","crates":9},{"id":"g1","orderId":"o","lineId":"g","crates":2},{"id":"g2","orderId":"o","lineId":"g","crates":2}]'));
insert into public.results select '06_grilla_excede',public.t_save(2,7,public.p('[{"id":"v","orderId":"o","lineId":"viejo","crates":9},{"id":"a","orderId":"o","lineId":"l","crates":3,"male":3,"female":0}]','[{"orderId":"o","lineId":"l","supplier":"S","part":"female","amount":2},{"orderId":"o","lineId":"l","supplier":"T","part":"female","amount":1}]'));
-- Cantidad no se suma a M+H; tope siempre definido; unidades de gallina acumuladas entre proveedores.
create temp table base(plans jsonb);
insert into base values ('[{"id":"v","orderId":"o","lineId":"viejo","crates":9},{"id":"a","orderId":"o","lineId":"l","crates":3,"male":3,"female":0}]');
insert into public.results select '07_cantidad_no_suma',public.t_save(2,9,public.p((select (plans||'[{"id":"x","orderId":"o","lineId":"x","crates":6}]')::text from base)));
insert into public.results select '08_cantidad_en_mh',public.t_save(2,10,public.p((select plans::text from base),'[{"orderId":"o","lineId":"x","supplier":"S","part":"quantity","amount":1}]'));
insert into public.results select '09_sin_cantidad',public.t_save(2,11,public.p((select (plans||'[{"id":"z","orderId":"o","lineId":"z","crates":1}]')::text from base)));
insert into public.results select '10_und_mh',public.t_save(2,12,public.p((select (plans||'[{"id":"u","orderId":"o","lineId":"u","crates":1}]')::text from base)));
insert into public.results select '11_unidades_excede',public.t_save(2,13,public.p((select plans::text from base),'[{"orderId":"o","lineId":"g","supplier":"S","part":"quantity","amount":8},{"orderId":"o","lineId":"g","supplier":"T","part":"quantity","amount":6}]'));
insert into public.results select '12_parciales',public.t_save(2,14,public.p((select (plans||'[{"id":"g1","orderId":"o","lineId":"g","crates":2},{"id":"g2","orderId":"o","lineId":"g","crates":1},{"id":"x","orderId":"o","lineId":"x","crates":5}]')::text from base),'[{"orderId":"o","lineId":"g","supplier":"S","part":"quantity","amount":8},{"orderId":"o","lineId":"g","supplier":"T","part":"quantity","amount":5}]'));
reset role; reset session authorization;
-- Referencia vencida o sustituida: no acredita.
update f2_eval_private.order_limits set expires_at=clock_timestamp()-interval '1 second';
set session authorization authenticator; set role authenticated;
insert into public.results select '13_vencida',public.t_save(3,8,public.p('[{"id":"v","orderId":"o","lineId":"viejo","crates":9},{"id":"a","orderId":"o","lineId":"l","crates":1}]'));
reset role; reset session authorization;
do $$declare got text; begin
 select string_agg(k||'='||v,' ' order by k) into got from public.results;
 if got<>'00_previa=OK 01_sin_referencia=EVAL_ORDER_UNVERIFIED 02_dentro=OK 03_excede_macho=EVAL_ORDER_LIMIT 04_excede_total=EVAL_ORDER_LIMIT 05_gallinas=EVAL_ORDER_LIMIT 06_grilla_excede=EVAL_ORDER_LIMIT 07_cantidad_no_suma=EVAL_ORDER_LIMIT 08_cantidad_en_mh=EVAL_ORDER_LIMIT 09_sin_cantidad=EVAL_ORDER_LIMIT 10_und_mh=EVAL_ORDER_LIMIT 11_unidades_excede=EVAL_ORDER_LIMIT 12_parciales=OK 13_vencida=EVAL_ORDER_UNVERIFIED' then raise exception 'EVAL_ORDER_FAIL %',got; end if;
 raise notice 'EVAL_ORDER_PASS %',got;
end$$;

\ir ../../supabase/candidates/20261216230000_f2_evaluation_order_limits.rollback.sql
do $$begin
 if to_regclass('f2_eval_private.order_limits') is not null or to_regprocedure('public.f2_eval_record_order_limits(uuid,date,jsonb,jsonb)') is not null then raise exception 'EVAL_ORDER_ROLLBACK'; end if;
 raise notice 'EVAL_ORDER_ROLLBACK_PASS';
end$$;

-- Tara validada en servidor (20261216240000), aislada del resto de reglas. La pesada previa conserva su tara.
alter table f2_eval_private.session_current disable trigger user;
update f2_eval_private.session_current set payload=jsonb_set(payload,'{captures}','[{"id":"h","crate":"JA","tarePerCrate":6.0}]');
\ir ../../supabase/candidates/20261216240000_f2_evaluation_crate_tares.sql
alter table f2_eval_private.session_current enable trigger f2_eval_crate_tares;
do $$
declare got text:=''; extra text;
begin
 foreach extra in array array['{"id":"n","crate":"C","tarePerCrate":7.05}','{"id":"n2","crate":"JA","tarePerCrate":6.0}','{"id":"n3","crate":"JR","tarePerCrate":7}'] loop
  begin
   update f2_eval_private.session_current set payload=jsonb_set(payload,'{captures}',(payload->'captures')||extra::jsonb);
   got:=got||'OK ';
  exception when others then got:=got||sqlerrm||' ';
  end;
 end loop;
 if got<>'OK EVAL_TARE EVAL_TARE ' then raise exception 'EVAL_TARE_FAIL %',got; end if;
 raise notice 'EVAL_TARE_PASS %',got;
end$$;

-- Neto validado en servidor (20261228100000), aislado. La pesada previa se conserva aunque no cuadre.
alter table f2_eval_private.session_current disable trigger f2_eval_crate_tares;
update f2_eval_private.session_current set payload=jsonb_set(payload,'{captures}','[{"id":"h","crate":"JA","crates":2,"tarePerCrate":6.2,"gross":100,"net":1}]');
\ir ../../supabase/candidates/20261228100000_f2_evaluation_capture_net.sql
do $$
declare t record; got text; kept jsonb; base jsonb;
begin
 select payload->'captures' into base from f2_eval_private.session_current limit 1;
 for t in select * from (values
  ('valido','{"id":"n","crates":2,"tarePerCrate":6.2,"gross":100,"net":87.6}','OK'),
  ('ruido de coma flotante','{"id":"n","crates":2,"tarePerCrate":6.2,"gross":120.4,"net":108.00000000000001}','OK'),
  ('envase SE sin tara','{"id":"n","crates":1,"tarePerCrate":0,"gross":50,"net":50}','OK'),
  ('tolerancia +0.01','{"id":"n","crates":2,"tarePerCrate":6.2,"gross":100,"net":87.61}','OK'),
  ('tolerancia -0.01','{"id":"n","crates":2,"tarePerCrate":6.2,"gross":100,"net":87.59}','OK'),
  ('fuera de tolerancia +','{"id":"n","crates":2,"tarePerCrate":6.2,"gross":100,"net":87.6101}','EVAL_NET'),
  ('fuera de tolerancia -','{"id":"n","crates":2,"tarePerCrate":6.2,"gross":100,"net":87.5899}','EVAL_NET'),
  ('neto distinto','{"id":"n","crates":2,"tarePerCrate":6.2,"gross":100,"net":90}','EVAL_NET'),
  ('neto cero','{"id":"n","crates":2,"tarePerCrate":6.2,"gross":12.4,"net":0}','EVAL_NET'),
  ('neto negativo que cuadra','{"id":"n","crates":2,"tarePerCrate":6.2,"gross":10,"net":-2.4}','EVAL_NET'),
  ('tara negativa que cuadra','{"id":"n","crates":2,"tarePerCrate":-1,"gross":100,"net":102}','EVAL_NET'),
  ('neto nulo','{"id":"n","crates":2,"tarePerCrate":6.2,"gross":100,"net":null}','EVAL_NET'),
  ('bruto nulo','{"id":"n","crates":2,"tarePerCrate":6.2,"gross":null,"net":87.6}','EVAL_NET'),
  ('tara nula','{"id":"n","crates":2,"tarePerCrate":null,"gross":100,"net":87.6}','EVAL_NET'),
  ('jabas nulas','{"id":"n","crates":null,"tarePerCrate":6.2,"gross":100,"net":87.6}','EVAL_NET'),
  ('sin neto','{"id":"n","crates":2,"tarePerCrate":6.2,"gross":100}','EVAL_NET'),
  ('neto como texto','{"id":"n","crates":2,"tarePerCrate":6.2,"gross":100,"net":"87.6"}','EVAL_NET'),
  ('cero jabas','{"id":"n","crates":0,"tarePerCrate":6.2,"gross":100,"net":100}','EVAL_NET'),
  ('jabas negativas','{"id":"n","crates":-1,"tarePerCrate":6.2,"gross":100,"net":106.2}','EVAL_NET'),
  ('jabas fraccionarias','{"id":"n","crates":1.5,"tarePerCrate":6.2,"gross":100,"net":90.7}','EVAL_NET'),
  ('elemento nulo','null','EVAL_NET'),
  ('elemento que no es objeto','"x"','EVAL_NET')
 ) as v(label,capture,expected) loop
  begin
   update f2_eval_private.session_current set payload=jsonb_set(payload,'{captures}',base||jsonb_build_array(t.capture::jsonb));
   got:='OK';
   raise exception 'EVAL_NET_UNDO';
  exception when others then if sqlerrm<>'EVAL_NET_UNDO' then got:=sqlerrm; end if;
  end;
  if got<>t.expected then raise exception 'EVAL_NET_FAIL %: %',t.label,got; end if;
 end loop;
 -- Una lista de pesadas nula no se admite.
 begin
  update f2_eval_private.session_current set payload=jsonb_set(payload,'{captures}','null');
  raise exception 'EVAL_NET_FAIL lista nula aceptada';
 exception when others then if sqlerrm like 'EVAL_NET_FAIL%' then raise; end if;
 end;
 -- Lo que no toca las pesadas guardadas se sigue pudiendo guardar.
 update f2_eval_private.session_current set payload=jsonb_set(payload,'{history}','[]');
 select payload->'captures'->0 into kept from f2_eval_private.session_current limit 1;
 if kept->>'net' is distinct from '1' then raise exception 'EVAL_NET_HISTORY_FAIL %',kept; end if;
 -- Modificar una pesada previa que no cuadra si se rechaza.
 begin
  update f2_eval_private.session_current set payload=jsonb_set(payload,'{captures,0,crate}','"C"');
  raise exception 'EVAL_NET_FAIL pesada previa modificada aceptada';
 exception when others then if sqlerrm<>'EVAL_NET' then raise; end if;
 end;
 -- Alta de una jornada nueva: todas sus pesadas se comprueban.
 for t in select * from (values ('2031-01-01','87.6','OK'),('2031-01-02','90','EVAL_NET')) as v(day,net,expected) loop
  begin
   insert into f2_eval_private.session_current
   select (jsonb_populate_record(s,jsonb_build_object('day',t.day,'payload',jsonb_set(s.payload,'{captures}',('[{"id":"i","crates":2,"tarePerCrate":6.2,"gross":100,"net":'||t.net||'}]')::jsonb)))).*
     from f2_eval_private.session_current s limit 1;
   got:='OK';
   raise exception 'EVAL_NET_UNDO';
  exception when others then if sqlerrm<>'EVAL_NET_UNDO' then got:=sqlerrm; end if;
  end;
  if got<>t.expected then raise exception 'EVAL_NET_INSERT_FAIL %: %',t.net,got; end if;
 end loop;
 raise notice 'EVAL_NET_PASS';
end$$;
\ir ../../supabase/candidates/20261228100000_f2_evaluation_capture_net.rollback.sql
do $$begin
 if to_regprocedure('f2_eval_private.capture_net_trigger()') is not null
    or exists(select 1 from pg_trigger where tgname='f2_eval_capture_net')
    or not exists(select 1 from pg_trigger where tgname='f2_eval_crate_tares') then raise exception 'EVAL_NET_ROLLBACK'; end if;
 update f2_eval_private.session_current set payload=jsonb_set(payload,'{captures}',(payload->'captures')||'{"id":"r","crates":2,"tarePerCrate":6.2,"gross":100,"net":90}'::jsonb);
 raise notice 'EVAL_NET_ROLLBACK_PASS';
end$$;
-- La candidata se puede volver a instalar y retirar; con la tara activa, ambas reglas conviven.
alter table f2_eval_private.session_current enable trigger f2_eval_crate_tares;
\ir ../../supabase/candidates/20261228100000_f2_evaluation_capture_net.sql
do $$
declare got text:=''; extra text;
begin
 foreach extra in array array[
  '{"id":"b1","crate":"JA","crates":2,"tarePerCrate":6.2,"gross":100,"net":87.6}',
  '{"id":"b2","crate":"JA","crates":2,"tarePerCrate":6.2,"gross":100,"net":90}',
  '{"id":"b3","crate":"JA","crates":2,"tarePerCrate":6.0,"gross":100,"net":88}'] loop
  begin
   update f2_eval_private.session_current set payload=jsonb_set(payload,'{captures}',(payload->'captures')||extra::jsonb);
   got:=got||'OK ';
  exception when others then got:=got||sqlerrm||' ';
  end;
 end loop;
 if got<>'OK EVAL_NET EVAL_TARE ' then raise exception 'EVAL_NET_COMBINED_FAIL %',got; end if;
 raise notice 'EVAL_NET_COMBINED_PASS %',got;
end$$;
\ir ../../supabase/candidates/20261228100000_f2_evaluation_capture_net.rollback.sql

-- Jornada compartida (20261216250000): el miembro lee y guarda la sesion del titular, con revision y autor.
\ir ../../supabase/candidates/20261216230000_f2_evaluation_order_limits.sql
drop trigger f2_eval_crate_tares on f2_eval_private.session_current;
create table public.routes(id uuid primary key,purchase_order_id uuid,supplier_name_snapshot text);
create table public.route_lines(id uuid primary key,route_id uuid);
create table net09_t1_private.route_grants(profile_id uuid,route_id uuid,purchase_order_id uuid,expires_at timestamptz,revoked_at timestamptz);
insert into public.routes values ('a1000000-0000-4000-8000-000000000001','a2000000-0000-4000-8000-000000000001','S');
insert into public.route_lines values ('a3000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001');
-- El pedido 'p' solo lo puede leer el titular.
create or replace function public.p07_verified_order_scope_v1(date,text) returns boolean language sql stable as $$
 select $2='o' or ($2='p' and current_setting('request.jwt.claims',true)::jsonb->>'sub'='70000000-0000-4000-8000-000000000001')$$;
\ir ../../supabase/candidates/20261216250000_f2_evaluation_shared_days.sql
alter table f2_eval_private.session_current enable trigger user;
update f2_eval_private.session_current set payload=public.p('[]');
insert into auth.sessions values ('71000000-0000-4000-8000-000000000002','70000000-0000-4000-8000-000000000002',now()+interval '1 hour');
insert into public.profiles(id,is_active) values ('70000000-0000-4000-8000-000000000002',true);
insert into f2_eval_private.actor_scope(actor,day,expires_at) values ('70000000-0000-4000-8000-000000000002','2026-12-01',now()+interval '1 hour');
create function public.t_member(rev int,n int) returns text language plpgsql as $$
declare seen jsonb;
begin
 perform set_config('request.jwt.claims','{"sub":"70000000-0000-4000-8000-000000000002","session_id":"71000000-0000-4000-8000-000000000002","exp":4102444800,"role":"authenticated","aud":"authenticated","is_anonymous":false}',true);
 seen:=public.f2_eval_session_load('2026-12-01');
 if rev is null then return seen->>'revision'; end if;
 perform public.f2_eval_session_save('2026-12-01',rev,('73000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,public.p('[]'));
 return 'OK';
exception when others then return sqlerrm;
end$$;
grant execute on function public.t_member(int,int) to authenticated;
truncate public.results;
create function public.f2_eval_session_load_rev() returns bigint language sql security definer as $$
 select revision from f2_eval_private.session_current where actor='70000000-0000-4000-8000-000000000001' and day='2026-12-01'$$;
grant execute on function public.f2_eval_session_load_rev() to authenticated;
-- Guardado individual despues de instalar: sin miembros no cambia nada.
set role service_role;
select public.f2_eval_record_order_limits('70000000-0000-4000-8000-000000000001','2026-12-01','["o"]','[{"orderId":"o","lineId":"l","unit":"JABAS","male":3,"female":2}]');
reset role;
set session authorization authenticator; set role authenticated;
insert into public.results select '0_individual',public.t_save((select revision::int from (select (public.f2_eval_session_load_rev())::int revision) z),20,public.p('[{"id":"a","orderId":"o","lineId":"l","crates":2,"male":2,"female":0}]','[{"orderId":"o","lineId":"l","supplier":"S","part":"male","amount":2}]'));
reset role; reset session authorization;
set session authorization authenticator; set role authenticated;
insert into public.results select '1_sin_miembro',public.t_member(null,0);
reset role; reset session authorization;
insert into f2_eval_private.day_members(day,actor,owner,level,expires_at) values ('2026-12-01','70000000-0000-4000-8000-000000000002','70000000-0000-4000-8000-000000000001','operador',now()+interval '1 hour');
create table public.owner_rev as select revision::int rev from f2_eval_private.session_current where actor='70000000-0000-4000-8000-000000000001';
grant select on public.owner_rev to authenticated;
set session authorization authenticator; set role authenticated;
insert into public.results select '2_compartida',case when public.t_member(null,0)=(select rev::text from public.owner_rev) then 'OK' else 'NO' end;
insert into public.results select '3_guarda',public.t_member((select rev from public.owner_rev),1);
insert into public.results select '4_revision_vieja',public.t_member((select rev from public.owner_rev),2);
reset role; reset session authorization;
do $$declare got text; begin
 select string_agg(k||'='||v,' ' order by k) into got from public.results;
 if got<>'0_individual=OK 1_sin_miembro=0 2_compartida=OK 3_guarda=OK 4_revision_vieja=EVAL_REVISION_CONFLICT'
    or not exists(select 1 from f2_eval_private.session_history where actor='70000000-0000-4000-8000-000000000001' and saved_by='70000000-0000-4000-8000-000000000002')
    or exists(select 1 from f2_eval_private.session_current where actor='70000000-0000-4000-8000-000000000002') then raise exception 'EVAL_SHARED_FAIL %',got; end if;
 raise notice 'EVAL_SHARED_PASS %',got;
end$$;

-- Lectura por concesion: un pedido o una ruta sin autorizacion niega la sesion compartida a ese operador.
truncate public.results;
alter table f2_eval_private.session_current disable trigger user;
update f2_eval_private.session_current set payload=public.p('[]','[{"orderId":"p","lineId":"l","supplier":"S","part":"male","amount":1}]') where actor='70000000-0000-4000-8000-000000000001';
alter table f2_eval_private.session_current enable trigger user;
-- Guardado directo sin cargar antes: tampoco puede reemplazar contenido que no puede leer.
create function public.t_shared() returns text language plpgsql as $$
begin
 perform set_config('request.jwt.claims','{"sub":"70000000-0000-4000-8000-000000000002","session_id":"71000000-0000-4000-8000-000000000002","exp":4102444800,"role":"authenticated","aud":"authenticated","is_anonymous":false}',true);
 return public.f2_eval_day_shared('2026-12-01')::text;
end$$;
grant execute on function public.t_shared() to authenticated;
create function public.t_member_save(rev int,n int) returns text language plpgsql as $$
begin
 perform set_config('request.jwt.claims','{"sub":"70000000-0000-4000-8000-000000000002","session_id":"71000000-0000-4000-8000-000000000002","exp":4102444800,"role":"authenticated","aud":"authenticated","is_anonymous":false}',true);
 perform public.f2_eval_session_save('2026-12-01',rev,('73000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,public.p('[]'));
 return 'OK';
exception when others then return sqlerrm;
end$$;
grant execute on function public.t_member_save(int,int) to authenticated;
set session authorization authenticator; set role authenticated;
insert into public.results select '1_pedido_ajeno',public.t_member(null,0);
insert into public.results select '2_no_sobrescribe',public.t_member_save(public.f2_eval_session_load_rev()::int,3);
reset role; reset session authorization;
alter table f2_eval_private.session_current disable trigger user;
update f2_eval_private.session_current set payload=jsonb_set(public.p('[]'),'{loadAdjustments}','[{"rowId":"a3000000-0000-4000-8000-000000000001"}]') where actor='70000000-0000-4000-8000-000000000001';
alter table f2_eval_private.session_current enable trigger user;
set session authorization authenticator; set role authenticated;
insert into public.results select '3_sin_ruta',public.t_member(null,0);
reset role; reset session authorization;
insert into net09_t1_private.route_grants values ('70000000-0000-4000-8000-000000000002','a1000000-0000-4000-8000-000000000001','a2000000-0000-4000-8000-000000000001',null,null);
set session authorization authenticator; set role authenticated;
insert into public.results select '4_con_ruta',case when public.t_member(null,0)~'^[0-9]+$' then 'OK' else 'NO' end;
insert into public.results select '5_compartida',public.t_shared();
reset role; reset session authorization;
alter table f2_eval_private.session_current disable trigger user;
update f2_eval_private.session_current set payload=jsonb_set(public.p('[]'),'{stockCounts}','[{"supplier":"OTRO"}]') where actor='70000000-0000-4000-8000-000000000001';
alter table f2_eval_private.session_current enable trigger user;
set session authorization authenticator; set role authenticated;
insert into public.results select '6_proveedor_ajeno',public.t_member(null,0);
reset role; reset session authorization;
alter table f2_eval_private.session_current disable trigger user;
update f2_eval_private.session_current set payload=jsonb_set(public.p('[]'),'{stockCounts}','[{"supplier":"S"}]') where actor='70000000-0000-4000-8000-000000000001';
alter table f2_eval_private.session_current enable trigger user;
set session authorization authenticator; set role authenticated;
insert into public.results select '7_proveedor_propio',case when public.t_member(null,0)~'^[0-9]+$' then 'OK' else 'NO' end;
reset role; reset session authorization;
do $$declare got text; begin
 select string_agg(k||'='||v,' ' order by k) into got from public.results;
 if got<>'1_pedido_ajeno=EVAL_DENIED 2_no_sobrescribe=EVAL_DENIED 3_sin_ruta=EVAL_DENIED 4_con_ruta=OK 5_compartida=true 6_proveedor_ajeno=EVAL_DENIED 7_proveedor_propio=OK' then raise exception 'EVAL_SHARED_READ_FAIL %',got; end if;
 raise notice 'EVAL_SHARED_READ_PASS %',got;
end$$;

-- Registros por trailer en jornada compartida (20261217110000): sin la ruta T1, el miembro no lee la sesion.
truncate public.results;
\ir ../../supabase/candidates/20261217110000_f2_evaluation_trailer_route_scope.sql
alter table f2_eval_private.session_current disable trigger user;
update f2_eval_private.session_current set payload=jsonb_set(public.p('[]'),'{trailerEvents}','[{"type":"guide","routeId":"a1000000-0000-4000-8000-000000000001"}]') where actor='70000000-0000-4000-8000-000000000001';
alter table f2_eval_private.session_current enable trigger user;
set session authorization authenticator; set role authenticated;
insert into public.results select '1_ruta_propia',case when public.t_member(null,0)~'^[0-9]+$' then 'OK' else 'NO' end;
reset role; reset session authorization;
alter table f2_eval_private.session_current disable trigger user;
update f2_eval_private.session_current set payload=jsonb_set(public.p('[]'),'{trailerEvents}','[{"type":"guide","routeId":"a1000000-0000-4000-8000-0000000000ff"}]') where actor='70000000-0000-4000-8000-000000000001';
alter table f2_eval_private.session_current enable trigger user;
set session authorization authenticator; set role authenticated;
insert into public.results select '2_ruta_ajena',public.t_member(null,0);
reset role; reset session authorization;
\ir ../../supabase/candidates/20261217110000_f2_evaluation_trailer_route_scope.rollback.sql
set session authorization authenticator; set role authenticated;
insert into public.results select '3_retirado',case when public.t_member(null,0)~'^[0-9]+$' then 'OK' else 'NO' end;
reset role; reset session authorization;
do $$declare got text; begin
 select string_agg(k||'='||v,' ' order by k) into got from public.results;
 if got<>'1_ruta_propia=OK 2_ruta_ajena=EVAL_DENIED 3_retirado=OK' then raise exception 'EVAL_TRAILER_ROUTE_FAIL %',got; end if;
 raise notice 'EVAL_TRAILER_ROUTE_PASS %',got;
end$$;

-- Funciones T2, inventario apagado/encendido y jornadas reales (20261216260000-280000) sobre estructuras t2 simuladas.
reset role; reset session authorization;
create schema t2;
create table t2.operational_duties(id uuid primary key default gen_random_uuid(),profile_id uuid not null,duty_code text not null check(duty_code in ('AUXILIAR','CHOFER')),
 assigned_by uuid,assigned_at timestamptz not null default now(),valid_until timestamptz,revoked_at timestamptz,revoked_by uuid);
create table t2.inventory_buckets(id uuid primary key default gen_random_uuid(),scope_id text not null,location_id text not null,zone text not null check(zone in ('TEMPORAL','STOCK')),
 lot_ref text not null,product_ref text not null,variant_ref text,size_ref text,sex text,condition_ref text,unit text not null check(unit in ('UND','JABAS','KG_MILLI')),
 physical_qty bigint not null default 0 check(physical_qty>=0),reserved_qty bigint not null default 0,version bigint not null default 0);
create table t2.inventory_operation_receipts(request_key uuid primary key,operation_type text not null check(operation_type in ('ARRIVAL','RECEIVE','MOVE','RESERVE','UNDO','AUTHORIZE','DEPART','RETURN_REQUEST','RETURN_ACCEPT')),payload_sha256 text not null,actor_profile_id uuid not null,result_json jsonb not null,committed_at timestamptz not null default now());
create table t2.inventory_audit_events(id uuid primary key default gen_random_uuid(),request_key uuid not null unique references t2.inventory_operation_receipts,event_type text not null check(event_type in ('RECEIVE','MOVE','RETURN_ACCEPT')),
 actor_profile_id uuid not null,business_ref text not null,reason text,occurred_at timestamptz not null default now());
create schema p07_verified_scope;
create table p07_verified_scope.order_grants(profile_id uuid,header_id text,delivery_date date check(delivery_date>=date '2026-11-01' and delivery_date<=date '2026-12-07'),expires_at timestamptz,revoked_at timestamptz,primary key(profile_id,header_id,delivery_date));
create or replace function persist07_sales_api.can_read_orders() returns boolean language sql stable as 'select false';
grant usage on schema persist07_sales_api to f2_eval_executor;
insert into public.profiles(id,is_active) values ('70000000-0000-4000-8000-000000000009',true);
insert into auth.sessions values ('71000000-0000-4000-8000-000000000009','70000000-0000-4000-8000-000000000009',now()+interval '1 hour');
insert into p07_verified_scope.order_grants values ('70000000-0000-4000-8000-000000000009','5','2026-12-01',now()+interval '1 hour',null);

-- Lectura de pedidos con la misma forma que la instalada: nombres, valor por defecto y puerta.
create or replace function public.p07_verified_order_scope_v1(p_delivery_date date,p_header_id text) returns boolean
language sql stable security definer set search_path='' as $$
 SELECT coalesce(persist07_sales_api.can_read_orders(),false)
  AND p_delivery_date BETWEEN DATE '2026-11-01' AND DATE '2026-12-07'
  and exists(select 1 from p07_verified_scope.order_grants g where g.profile_id=auth.uid() and g.header_id=p_header_id and g.delivery_date=p_delivery_date
    and g.revoked_at is null and g.expires_at>statement_timestamp())
$$;
create function public.p07_verified_order_granted_ids_v1(p_delivery_date date,p_after_header_id text default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not coalesce(persist07_sales_api.can_read_orders(),false) then raise exception 'P07_SCOPE_FORBIDDEN' using errcode='42501'; end if;
 IF p_delivery_date IS NULL OR p_delivery_date NOT BETWEEN DATE '2026-11-01' AND DATE '2026-12-07' THEN raise exception 'P07_SCOPE_INVALID' using errcode='22023'; end if;
 return (select jsonb_build_object('ids',coalesce(jsonb_agg(g.header_id),'[]'::jsonb)) from p07_verified_scope.order_grants g where g.profile_id=auth.uid() and g.delivery_date=p_delivery_date);
end$$;
\ir ../../supabase/candidates/20261216260000_t2_operational_access.sql
\ir ../../supabase/candidates/20261216270000_t2_operational_inventory.sql

create table public.t2_results(k text primary key,v text); grant all on public.t2_results to authenticated;
create function public.t_op(q text) returns text language plpgsql as $$
declare r text;
begin
 perform set_config('request.jwt.claims','{"sub":"70000000-0000-4000-8000-000000000009","session_id":"71000000-0000-4000-8000-000000000009","exp":4102444800,"role":"authenticated","aud":"authenticated","is_anonymous":false}',true);
 execute q into r; return r;
exception when others then return sqlerrm;
end$$;
grant execute on function public.t_op(text) to authenticated;
create function public.t_post(n int,op text,line text) returns text language sql as $$
 select public.t_op(format('select public.f2_inventory_post(%L,%L,%L::jsonb)->>''lines''','74000000-0000-4000-8000-'||lpad(n::text,12,'0'),op,'['||line||']'))$$;
grant execute on function public.t_post(int,text,text) to authenticated;
\set line '{"location":"fijo","zone":"STOCK","lot":"r1","supplier":"S","product":"P","kg":100.5,"birds":70,"crates":10}'
\set big '{"location":"fijo","zone":"STOCK","lot":"r1","supplier":"S","product":"P","kg":900,"birds":1,"crates":1,"toLocation":"camion","toZone":"MOVIL"}'

set session authorization authenticator; set role authenticated;
insert into public.t2_results select '01_sin_funcion',public.t_op($q$select public.p07_verified_order_scope_v1('2026-12-01','5')::text$q$);
reset role; reset session authorization;
insert into t2.operational_duties(profile_id,duty_code) values ('70000000-0000-4000-8000-000000000009','T2_PESADOR');
set session authorization authenticator; set role authenticated;
insert into public.t2_results select '02_concedido',public.t_op($q$select public.p07_verified_order_scope_v1('2026-12-01','5')::text$q$);
insert into public.t2_results select '03_no_concedido',public.t_op($q$select public.p07_verified_order_scope_v1('2026-12-01','7')::text$q$);
insert into public.t2_results select '04_apagado',public.t_post(1,'RECEIVE',:'line');
reset role; reset session authorization;
update t2.f2_inventory_control set enabled=true;
set session authorization authenticator; set role authenticated;
insert into public.t2_results select '05_recibe',public.t_post(1,'RECEIVE',:'line');
insert into public.t2_results select '06_repetido',public.t_post(1,'RECEIVE',:'line');
insert into public.t2_results select '07_sin_saldo',public.t_post(2,'MOVE',:'big');
insert into public.t2_results select '08_pesador_no_cuenta',public.t_post(3,'COUNT',:'line');
insert into public.t2_results select '09_pesador_no_consulta',public.t_op($q$select public.f2_inventory_balance()::text$q$);
reset role; reset session authorization;
insert into public.t2_results select '10_saldo',string_agg(unit||':'||physical_qty||':'||(counted_at is null),',' order by unit) from t2.inventory_buckets;
update t2.operational_duties set duty_code='T2_SUPERIOR';
set session authorization authenticator; set role authenticated;
insert into public.t2_results select '11_cuenta',public.t_post(4,'COUNT',:'line');
insert into public.t2_results select '12_acreditado',public.t_op($q$select public.f2_inventory_balance()->'lines'->0->>'anchored'$q$);
\set recount '{"location":"fijo","zone":"STOCK","lot":"r1","supplier":"S","product":"P","kg":80,"birds":60,"crates":8}'
\set ghost '{"location":"fijo","zone":"STOCK","lot":"sin-origen","supplier":"S","product":"P","kg":1,"birds":0,"crates":0,"toLocation":"camion","toZone":"MOVIL"}'
\set move '{"location":"fijo","zone":"STOCK","lot":"r1","supplier":"S","product":"P","kg":80,"birds":60,"crates":8,"toLocation":"camion","toZone":"MOVIL"}'
insert into public.t2_results select '12a_reconteo',public.t_post(5,'COUNT',:'recount');
insert into public.t2_results select '12b_reintento',public.t_post(5,'COUNT',:'recount');
insert into public.t2_results select '12c_clave_reusada',public.t_post(5,'COUNT',:'line');
insert into public.t2_results select '12d_sin_origen',public.t_post(6,'MOVE',:'ghost');
insert into public.t2_results select '12e_mueve',public.t_post(7,'MOVE',:'move');
insert into public.t2_results select '12f_mueve_reintento',public.t_post(7,'MOVE',:'move');
insert into public.t2_results select '12g_agotado',public.t_post(8,'MOVE',:'move');
reset role; reset session authorization;
insert into public.t2_results select '12h_traza',(select count(*) from t2.inventory_operation_receipts)||'/'||(select count(*) from t2.inventory_audit_events)||' antes='||
 (select string_agg((h->>'unit')||':'||(h->>'before')||'>'||(h->>'after'),',' order by h->>'unit') from t2.inventory_operation_receipts r, jsonb_array_elements(r.result_json->'counted') h where r.request_key='74000000-0000-4000-8000-000000000005');
insert into public.t2_results select '12i_saldo_final',string_agg(location_id||':'||unit||':'||physical_qty,',' order by location_id,unit) from t2.inventory_buckets where lot_ref='r1';
set session authorization authenticator; set role authenticated;
reset role; reset session authorization;
do $$begin insert into p07_verified_scope.order_grants values ('70000000-0000-4000-8000-000000000009','6','2026-12-20',now()+interval '1 hour',null);
 insert into public.t2_results values ('13_antes_de_transicion','admite');
exception when check_violation then insert into public.t2_results values ('13_antes_de_transicion','false'); end$$;
\ir ../../supabase/candidates/20261216280000_t2_operational_days.sql
insert into p07_verified_scope.order_grants values ('70000000-0000-4000-8000-000000000009','6','2026-12-20',now()+interval '1 hour',null);
set session authorization authenticator; set role authenticated;
insert into public.t2_results select '14_despues',public.t_op($q$select public.p07_verified_order_scope_v1('2026-12-20','6')::text$q$);
insert into public.t2_results select '15_abre_jornada',public.t_op($q$select public.f2_eval_open_day((statement_timestamp() at time zone 'America/Lima')::date)::text$q$);
reset role; reset session authorization;
update t2.operational_duties set duty_code='T2_PESADOR';
set session authorization authenticator; set role authenticated;
insert into public.t2_results select '16_pesador_no_abre',public.t_op($q$select public.f2_eval_open_day((statement_timestamp() at time zone 'America/Lima')::date+1)::text$q$);
reset role; reset session authorization;
do $$declare got text; begin
 select string_agg(k||'='||v,' ' order by k) into got from public.t2_results;
 if got<>'01_sin_funcion=false 02_concedido=true 03_no_concedido=false 04_apagado=INVENTORY_DISABLED 05_recibe=1 06_repetido=1 07_sin_saldo=INVENTORY_INSUFFICIENT 08_pesador_no_cuenta=INVENTORY_DENIED 09_pesador_no_consulta=INVENTORY_DENIED 10_saldo=JABAS:10:true,KG_MILLI:100500:true,UND:70:true 11_cuenta=1 12_acreditado=true 12a_reconteo=1 12b_reintento=1 12c_clave_reusada=INVENTORY_REQUEST_REUSED 12d_sin_origen=INVENTORY_INSUFFICIENT 12e_mueve=1 12f_mueve_reintento=1 12g_agotado=INVENTORY_INSUFFICIENT 12h_traza=4/4 antes=JABAS:10>8,KG_MILLI:100500>80000,UND:70>60 12i_saldo_final=camion:JABAS:8,camion:KG_MILLI:80000,camion:UND:60,fijo:JABAS:0,fijo:KG_MILLI:0,fijo:UND:0 13_antes_de_transicion=false 14_despues=true 15_abre_jornada=1 16_pesador_no_abre=EVAL_DENIED' then
  raise exception 'T2_OPERATIONAL_FAIL %',got; end if;
 raise notice 'T2_OPERATIONAL_PASS %',got;
end$$;
\ir t2_day_assignments.sql
\ir ../../supabase/candidates/20261216280000_t2_operational_days.rollback.sql
\ir ../../supabase/candidates/20261216270000_t2_operational_inventory.rollback.sql
\ir ../../supabase/candidates/20261216260000_t2_operational_access.rollback.sql
do $$begin
 if to_regprocedure('public.f2_inventory_post(uuid,text,jsonb)') is not null or to_regprocedure('public.f2_eval_open_day(date)') is not null
    or to_regprocedure('persist07_sales_api.can_read_verified_orders()') is not null then raise exception 'T2_ROLLBACK_FAIL'; end if;
 raise notice 'T2_ROLLBACK_PASS';
end$$;
\ir f2_trailer_records.sql
\ir f2_sex_redistribution.sql
\ir f2_trailer_close_without_reception.sql
