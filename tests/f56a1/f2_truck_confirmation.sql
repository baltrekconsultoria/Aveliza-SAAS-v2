-- Base desechable y datos sinteticos. Prueba de 20261218100000. Ejecutar en una base vacia.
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
create schema net09_t1_private;
grant usage on schema net09_t1_private to authenticated,aveliza_net09_reader;
create function net09_t1_private.route_supply(p_route_id uuid,p_line_limit integer) returns jsonb language sql stable security definer set search_path='' as $$select null::jsonb$$;
alter function net09_t1_private.route_supply(uuid,integer) owner to aveliza_net09_reader;
create table public.routes(id uuid primary key,purchase_order_id uuid,supplier_name_snapshot text);
create table public.route_lines(id uuid primary key,route_id uuid);
create table net09_t1_private.route_grants(profile_id uuid,route_id uuid,purchase_order_id uuid,expires_at timestamptz,revoked_at timestamptz);

\ir ../../supabase/candidates/20261214210028_f2_evaluation_session_persistence.sql
\ir ../../supabase/candidates/20261215170000_f2_evaluation_origin_validation.sql
\ir ../../supabase/candidates/20261215240000_f2_evaluation_physical_capture_and_bambues.sql
\ir ../../supabase/candidates/20261216100000_f2_evaluation_capture_annulment.sql
\ir ../../supabase/candidates/20261216150000_f2_evaluation_operation_records.sql
\ir ../../supabase/candidates/20261216200000_f2_evaluation_supervisor_scope.sql
\ir ../../supabase/candidates/20261216230000_f2_evaluation_order_limits.sql
\ir ../../supabase/candidates/20261216250000_f2_evaluation_shared_days.sql
\ir ../../supabase/candidates/20261217200000_f2_evaluation_sex_redistribution.sql
\ir ../../supabase/candidates/20261218100000_f2_evaluation_truck_confirmation.sql

-- Dos operadores con sesiones individuales sobre el mismo pedido.
insert into auth.sessions select ('71000000-0000-4000-8000-00000000000'||n)::uuid,('70000000-0000-4000-8000-00000000000'||n)::uuid,now()+interval '1 hour' from generate_series(1,2) n;
insert into public.profiles(id,is_active) select ('70000000-0000-4000-8000-00000000000'||n)::uuid,true from generate_series(1,2) n;
insert into f2_eval_private.actor_scope(actor,day,expires_at) select ('70000000-0000-4000-8000-00000000000'||n)::uuid,'2026-12-01',now()+interval '1 hour' from generate_series(1,2) n;
select public.f2_eval_record_order_limits(('70000000-0000-4000-8000-00000000000'||n)::uuid,'2026-12-01','["o"]',
 '[{"orderId":"o","lineId":"j","unit":"JABAS","male":6,"female":4},{"orderId":"o","lineId":"g","unit":"UND","quantity":12,"product":"Gallina Doble"},{"orderId":"o","lineId":"p","unit":"UND","male":4,"female":2,"product":"Pavo"},{"orderId":"o","lineId":"i","unit":"UND","quantity":5,"product":"Pavo"},{"orderId":"o","lineId":"k","unit":"KG","quantity":500,"product":"Pollo"},{"orderId":"o","lineId":"t","unit":"UND","male":5,"female":3,"product":"Pavo"},{"orderId":"o","lineId":"r","unit":"UND","quantity":25,"product":"Aves","birdType":"Roja","supplier":"Gallina"}]')
 from generate_series(1,2) n;

create table public.seq(n serial);
create table public.results(k text primary key,v text); grant all on public.results to authenticated; grant usage on sequence public.seq_n_seq to authenticated;
-- Guarda la sesion del operador con la revision vigente y devuelve OK o el motivo.
create function public.t_save(who int,payload jsonb) returns text language plpgsql as $$
declare rev bigint;
begin
 perform set_config('request.jwt.claims',format('{"sub":"70000000-0000-4000-8000-00000000000%s","session_id":"71000000-0000-4000-8000-00000000000%s","exp":4102444800,"role":"authenticated","aud":"authenticated","is_anonymous":false}',who,who),true);
 rev:=(public.f2_eval_session_load('2026-12-01')->>'revision')::bigint;
 perform public.f2_eval_session_save('2026-12-01',rev,('72000000-0000-4000-8000-'||lpad(nextval('public.seq_n_seq')::text,12,'0'))::uuid,payload);
 return 'OK';
exception when others then return sqlerrm;
end$$;
-- Lo que el operador ve de los camiones cargados por los demas.
create function public.t_status(who int) returns text language plpgsql as $$
begin
 perform set_config('request.jwt.claims',format('{"sub":"70000000-0000-4000-8000-00000000000%s","session_id":"71000000-0000-4000-8000-00000000000%s","exp":4102444800,"role":"authenticated","aud":"authenticated","is_anonymous":false}',who,who),true);
 return (select string_agg((x->>'truck')||':'||(x->>'crates')||':'||(x->>'confirmed'),',' order by x->>'truck') from jsonb_array_elements(public.f2_eval_truck_status('2026-12-01')) x);
end$$;
grant execute on function public.t_status(int) to authenticated;
create function public.plan(id text,line text,truck text,crates int,male int default null,female int default null,units text default null) returns jsonb language sql as $$
 select jsonb_strip_nulls(jsonb_build_object('units',units::jsonb))||jsonb_build_object('id',id,'orderId','o','lineId',line,'trailer',truck,'crates',crates,'male',male,'female',female)$$;
create function public.doc(plans jsonb[],confirmed text[] default '{}',trailers text default '["T1","T2","T3"]',capacity text default null) returns jsonb language sql as $$
 select jsonb_build_object('plans',to_jsonb(plans),'captures','[]'::jsonb,'origins','[]'::jsonb,'trailers',trailers::jsonb,
  'history',coalesce((select jsonb_agg(jsonb_build_object('sequence',i,'action','Confirmación de camión','reason',t,'before',null,'after',null,'at','2026-12-18T10:00:00Z') order by i) from unnest(confirmed) with ordinality c(t,i)),'[]'::jsonb))
  ||case when capacity is null then '{}'::jsonb else jsonb_build_object('trailerCapacity',capacity::jsonb) end$$;
grant execute on function public.t_save(int,jsonb),public.plan(text,text,text,int,int,int,text),public.doc(jsonb[],text[],text,text) to authenticated;

set session authorization authenticator; set role authenticated;
-- Gallina Doble: 7 + 5 unidades son 2 + 1 jabas y se aceptan; 13 unidades no; jabas mal calculadas tampoco.
insert into public.results select '01_gallina_repartida',public.t_save(1,public.doc(array[public.plan('g1','g','T1',2,null,null,'{"m":0,"h":0,"s":7}'),public.plan('g2','g','T2',1,null,null,'{"m":0,"h":0,"s":5}')]));
insert into public.results select '02_gallina_excede',public.t_save(1,public.doc(array[public.plan('g1','g','T1',2,null,null,'{"m":0,"h":0,"s":8}'),public.plan('g2','g','T2',1,null,null,'{"m":0,"h":0,"s":5}')]));
insert into public.results select '03_jabas_mal',public.t_save(1,public.doc(array[public.plan('g1','g','T1',1,null,null,'{"m":0,"h":0,"s":7}')]));
insert into public.results select '04_pavo',public.t_save(1,public.doc(array[public.plan('p1','p','T1',3,2,1,'{"m":4,"h":2,"s":0}')]));
insert into public.results select '05_pavo_impar',public.t_save(1,public.doc(array[public.plan('i1','i','T1',3,null,null,'{"m":0,"h":0,"s":5}')]));
-- 5 machos y 3 hembras ocupan 3 + 2 jabas; repartidos se controla cada sexo en unidades.
insert into public.results select '05f_pavo_por_sexo',public.t_save(1,public.doc(array[public.plan('t1','t','T1',5,3,2,'{"m":5,"h":3,"s":0}')]));
insert into public.results select '05g_pavo_reparto',public.t_save(1,public.doc(array[public.plan('t1','t','T1',1,1,0,'{"m":1,"h":0,"s":0}'),public.plan('t2','t','T2',4,2,2,'{"m":4,"h":3,"s":0}')]));
insert into public.results select '05h_pavo_excede_sexo',public.t_save(1,public.doc(array[public.plan('t1','t','T1',3,3,0,'{"m":5,"h":0,"s":0}'),public.plan('t2','t','T2',1,1,0,'{"m":1,"h":0,"s":0}')]));
insert into public.results select '05i_pavo_jabas_mal',public.t_save(1,public.doc(array[public.plan('t1','t','T1',4,3,2,'{"m":5,"h":3,"s":0}')]));
-- Las reglas anteriores siguen: linea sin referencia, gallinas sin detalle de unidades y exceso de jabas macho.
insert into public.results select '05a_sin_referencia',public.t_save(1,public.doc(array[public.plan('z','z','T1',1)]));
insert into public.results select '05b_gallina_sin_unidades',public.t_save(1,public.doc(array[public.plan('g1','g','T1',2),public.plan('g2','g','T2',2)]));
insert into public.results select '05c_excede_macho',public.t_save(1,public.doc(array[public.plan('a','j','T1',7,7,0)]));
-- Sin equivalencia no admite jabas; gallina Roja identificada por el proveedor admite 25 unidades en 3 jabas.
insert into public.results select '05d_sin_equivalencia',public.t_save(1,public.doc(array[public.plan('k1','k','T1',1)]));
insert into public.results select '05e_gallina_roja',public.t_save(1,public.doc(array[public.plan('r1','r','T1',3,null,null,'{"m":0,"h":0,"s":25}')]));
-- Confirmacion y bloqueo posterior.
insert into public.results select '06_vacio',public.t_save(1,public.doc(array[public.plan('a','j','T1',5,3,2)],array['T3']));
-- El exceso de capacidad no impide confirmar.
insert into public.results select '08_confirma_con_exceso',public.t_save(1,public.doc(array[public.plan('a','j','T1',5,3,2)],array['T1'],'["T1","T2","T3"]','{"T1":4}'));
insert into public.results select '09_cambia',public.t_save(1,public.doc(array[public.plan('a','j','T1',4,2,2)],array['T1']));
insert into public.results select '10_retira',public.t_save(1,public.doc('{}'::jsonb[],array['T1']));
insert into public.results select '11_agrega',public.t_save(1,public.doc(array[public.plan('a','j','T1',5,3,2),public.plan('b','j','T1',1,1,0)],array['T1']));
insert into public.results select '12_salida',public.t_save(1,public.doc(array[public.plan('a','j','T1',5,3,2)],array['T1'],'["T2","T1","T3"]'));
insert into public.results select '13_otro_camion',public.t_save(1,public.doc(array[public.plan('a','j','T1',5,3,2),public.plan('b','j','T2',1,1,0)],array['T1']));
-- Segundo operador: su sesion no ve la del primero, pero no puede confirmar mas de lo que queda.
insert into public.results select '14_borrador_2',public.t_save(2,public.doc(array[public.plan('c','j','T3',8,5,3)]));
insert into public.results select '15_excede_saldo',public.t_save(2,public.doc(array[public.plan('c','j','T3',8,5,3)],array['T3']));
insert into public.results select '16_saldo_exacto',public.t_save(2,public.doc(array[public.plan('c','j','T3',5,3,2)],array['T3']));
-- Camion compartido: el primero tiene carga en T2 y confirmo T1.
insert into public.results select '17_camion_con_carga_ajena',public.t_save(2,public.doc(array[public.plan('c','j','T3',5,3,2),public.plan('d','g','T2',1,null,null,'{"m":0,"h":0,"s":6}')],array['T3','T2']));
insert into public.results select '18_carga_confirmado',public.t_save(2,public.doc(array[public.plan('c','j','T3',5,3,2),public.plan('d','g','T1',1,null,null,'{"m":0,"h":0,"s":6}')],array['T3']));
insert into public.results select '19_confirma_confirmado',public.t_save(2,public.doc(array[public.plan('c','j','T3',5,3,2),public.plan('d','g','T1',1,null,null,'{"m":0,"h":0,"s":6}')],array['T3','T1']));
insert into public.results select '20_estado',public.t_status(2);
reset role; reset session authorization;
do $$declare got text; begin
 select string_agg(k||'='||v,' ' order by k collate "C") into got from public.results;
 if got<>'01_gallina_repartida=OK 02_gallina_excede=EVAL_ORDER_LIMIT 03_jabas_mal=EVAL_ORDER_UNITS 04_pavo=OK 05_pavo_impar=OK 05a_sin_referencia=EVAL_ORDER_UNVERIFIED 05b_gallina_sin_unidades=EVAL_ORDER_LIMIT 05c_excede_macho=EVAL_ORDER_LIMIT 05d_sin_equivalencia=EVAL_ORDER_LIMIT 05e_gallina_roja=OK 05f_pavo_por_sexo=OK 05g_pavo_reparto=OK 05h_pavo_excede_sexo=EVAL_ORDER_LIMIT 05i_pavo_jabas_mal=EVAL_ORDER_UNITS 06_vacio=EVAL_TRUCK_EMPTY 08_confirma_con_exceso=OK 09_cambia=EVAL_TRUCK_CONFIRMED 10_retira=EVAL_TRUCK_CONFIRMED 11_agrega=EVAL_TRUCK_CONFIRMED 12_salida=EVAL_TRUCK_CONFIRMED 13_otro_camion=OK 14_borrador_2=OK 15_excede_saldo=EVAL_CONFIRM_BALANCE 16_saldo_exacto=OK 17_camion_con_carga_ajena=EVAL_TRUCK_SHARED 18_carga_confirmado=EVAL_TRUCK_TAKEN 19_confirma_confirmado=EVAL_TRUCK_TAKEN 20_estado=T1:5:true,T2:1:false' then
  raise exception 'TRUCK_CONFIRM_FAIL %',got; end if;
 raise notice 'TRUCK_CONFIRM_PASS %',got;
end$$;
