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

-- Sedes, maestro de vehiculos y compras: solo las columnas que el candidato lee.
create table public.sites(id uuid primary key,code text,name text,is_active boolean);
create table public.site_users(profile_id uuid primary key,site_id uuid);
create table public.fleet_units(id uuid primary key,plate text,status text,vehicle_type text,capacity_crates integer);
create table public.purchase_orders(id uuid primary key,dispatch_date date,supplier_name_snapshot text,operational_status text);
create table public.purchase_order_items(purchase_order_id uuid,product_name_snapshot text,birds_per_crate smallint);
insert into public.sites values('5a000000-0000-4000-8000-000000000001','A','Sede A',true),('5a000000-0000-4000-8000-000000000002','B','Sede B',true);
insert into public.fleet_units values('f1000000-0000-4000-8000-000000000001','ABC-123','active','truck',null),('f1000000-0000-4000-8000-000000000002','TRA-001','active','tractor',null),
 ('f1000000-0000-4000-8000-000000000003','BAJ-001','inactive','truck',90),('f1000000-0000-4000-8000-000000000004','CAP-140','active','truck',140);
insert into public.purchase_orders select ('a0000000-0000-4000-8000-00000000000'||n)::uuid,case when n=5 then date '2026-12-02' else date '2026-12-01' end,
 (array['Redondos','Rocio','Rocio','Santa Elena','Otro'])[n],case when n=4 then 'cancelled' else 'scheduled' end from generate_series(1,5) n;
insert into public.purchase_order_items select ('a0000000-0000-4000-8000-00000000000'||n)::uuid,'Pollo '||sx,(array[8,8,9,7,8])[n] from generate_series(1,5) n, unnest(array['Macho','Hembra']) sx;
-- Brasa es otra categoria; un proveedor con densidad distinta por sexo y otro con compra de un solo sexo.
insert into public.purchase_orders values('a0000000-0000-4000-8000-000000000006','2026-12-01','Dispar','scheduled'),('a0000000-0000-4000-8000-000000000007','2026-12-01','Solo Macho','scheduled');
insert into public.purchase_order_items values('a0000000-0000-4000-8000-000000000001','Pollo Brasa Macho',6),('a0000000-0000-4000-8000-000000000006','Pollo Macho',8),
 ('a0000000-0000-4000-8000-000000000006','Pollo Hembra',9),('a0000000-0000-4000-8000-000000000007','Pollo Macho',8);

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

-- Personas sinteticas: 1 supervisor; 2 operador; 3 solo acceso; 4 miembro de otra jornada; 5 miembro de otra sede;
-- 6 supervisor de otra sede; 7 operador de la jornada compartida de 2; 8 acceso solo a otra jornada.
insert into auth.sessions select ('71000000-0000-4000-8000-00000000000'||n)::uuid,('70000000-0000-4000-8000-00000000000'||n)::uuid,now()+interval '1 hour' from generate_series(1,8) n;
insert into public.profiles(id,is_active) select ('70000000-0000-4000-8000-00000000000'||n)::uuid,true from generate_series(1,8) n;
insert into public.site_users select ('70000000-0000-4000-8000-00000000000'||n)::uuid,('5a000000-0000-4000-8000-00000000000'||case when n in (5,6) then 2 else 1 end)::uuid from generate_series(1,8) n;
insert into f2_eval_private.actor_scope(actor,day,expires_at) select ('70000000-0000-4000-8000-00000000000'||n)::uuid,'2026-12-01',now()+interval '1 hour' from generate_series(1,7) n;
insert into f2_eval_private.actor_scope(actor,day,expires_at) values('70000000-0000-4000-8000-000000000008','2026-12-02',now()+interval '1 hour');
insert into f2_eval_private.supervisor_scope(actor,day,expires_at) select ('70000000-0000-4000-8000-00000000000'||n)::uuid,'2026-12-01',now()+interval '1 hour' from unnest(array[1,6]) n;
insert into f2_eval_private.day_members(day,actor,owner,level,expires_at) values
 ('2026-12-01','70000000-0000-4000-8000-000000000002','70000000-0000-4000-8000-000000000002','operador',now()+interval '1 hour'),
 ('2026-12-01','70000000-0000-4000-8000-000000000007','70000000-0000-4000-8000-000000000002','operador',now()+interval '1 hour'),
 ('2026-12-02','70000000-0000-4000-8000-000000000004','70000000-0000-4000-8000-000000000004','operador',now()+interval '1 hour'),
 ('2026-12-01','70000000-0000-4000-8000-000000000005','70000000-0000-4000-8000-000000000001','operador',now()+interval '1 hour'),
 ('2026-12-02','70000000-0000-4000-8000-000000000008','70000000-0000-4000-8000-000000000008','operador',now()+interval '1 hour');
select public.f2_eval_record_order_limits(('70000000-0000-4000-8000-00000000000'||n)::uuid,'2026-12-01','["o"]',
 '[{"orderId":"o","lineId":"j","unit":"JABAS","male":6,"female":4},{"orderId":"o","lineId":"g","unit":"UND","quantity":12,"product":"Gallina Doble"},{"orderId":"o","lineId":"p","unit":"UND","male":4,"female":2,"product":"Pavo"},{"orderId":"o","lineId":"i","unit":"UND","quantity":5,"product":"Pavo"},{"orderId":"o","lineId":"k","unit":"KG","quantity":500,"product":"Pollo"},{"orderId":"o","lineId":"t","unit":"UND","male":5,"female":3,"product":"Pavo"},{"orderId":"o","lineId":"r","unit":"UND","quantity":25,"product":"Aves","birdType":"Roja","supplier":"Gallina"},{"orderId":"o","lineId":"q","unit":"UND","male":10,"female":5,"product":"Vivo","birdType":"POLLO","supplier":"redondos"},{"orderId":"o","lineId":"am","unit":"UND","male":16,"product":"Vivo","birdType":"POLLO","supplier":"Rocío"},{"orderId":"o","lineId":"se","unit":"UND","male":16,"product":"Cerrado","birdType":"POLLO","supplier":"Santa Elena"},{"orderId":"o","lineId":"di","unit":"UND","male":8,"female":9,"product":"Vivo","birdType":"POLLO","supplier":"Dispar"},{"orderId":"o","lineId":"sm","unit":"UND","male":8,"female":9,"product":"Vivo","birdType":"POLLO","supplier":"Solo Macho"},{"orderId":"o","lineId":"sg","unit":"UND","quantity":16,"product":"Vivo","birdType":"POLLO","supplier":"Redondos"},{"orderId":"o","lineId":"ar","unit":"UND","quantity":20,"product":"Destripado","birdType":"ROJA"}]')
 from generate_series(1,7) n;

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
create function public.t_claims(who int) returns void language sql as $$
 select set_config('request.jwt.claims',format('{"sub":"70000000-0000-4000-8000-00000000000%s","session_id":"71000000-0000-4000-8000-00000000000%s","exp":4102444800,"role":"authenticated","aud":"authenticated","is_anonymous":false}',who,who),true)$$;
-- Si puede confirmar y lo que las demas sesiones de su sede tienen en los camiones.
create function public.t_status(who int,d date default '2026-12-01') returns text language plpgsql as $$
declare got jsonb;
begin
 perform public.t_claims(who);
 got:=public.f2_eval_truck_status(d);
 return (got->>'canConfirm')||';'||coalesce((select string_agg((x->>'truck')||':'||(x->>'crates')||':'||(x->>'confirmed'),',' order by x->>'truck') from jsonb_array_elements(got->'trucks') x),'-');
exception when others then return sqlerrm;
end$$;
create function public.t_vehicles(who int,d date default '2026-12-01') returns text language plpgsql as $$
begin
 perform public.t_claims(who);
 return (select string_agg((x->>'plate')||':'||(x->>'capacity')||':'||(select string_agg(k,'+' order by k) from jsonb_object_keys(x) k),',' order by x->>'plate') from jsonb_array_elements(public.f2_eval_vehicles(d)) x);
exception when others then return sqlerrm;
end$$;
create function public.t_densities(who int) returns text language plpgsql as $$
begin
 perform public.t_claims(who);
 return (select string_agg((x->>'supplier')||'='||(x->>'densities')||':'||(select string_agg(k,'+' order by k) from jsonb_object_keys(x) k),';' order by x->>'supplier')
  from jsonb_array_elements(public.f2_eval_line_densities('2026-12-01','[{"orderId":"o","supplier":"Redondos","male":true,"female":true},{"orderId":"o","supplier":"Rocio","male":true,"female":false},{"orderId":"o","supplier":"Dispar","male":true,"female":false},{"orderId":"o","supplier":"Solo Macho","male":false,"female":true},{"orderId":"x","supplier":"Solo Macho","male":true,"female":false}]')) x);
exception when others then return sqlerrm;
end$$;
grant execute on function public.t_claims(int),public.t_status(int,date),public.t_vehicles(int,date),public.t_densities(int) to authenticated;
create function public.plan(id text,line text,truck text,crates int,male int default null,female int default null,units text default null) returns jsonb language sql as $$
 select jsonb_strip_nulls(jsonb_build_object('units',units::jsonb))||jsonb_build_object('id',id,'orderId','o','lineId',line,'trailer',truck,'crates',crates,'male',male,'female',female)$$;
create function public.doc(plans jsonb[],confirmed text[] default '{}',trailers text default '["T1","T2","T3"]',capacity text default null) returns jsonb language sql as $$
 select jsonb_build_object('plans',to_jsonb(plans),'captures','[]'::jsonb,'origins','[]'::jsonb,'trailers',trailers::jsonb,
  'history',coalesce((select jsonb_agg(jsonb_build_object('sequence',i,'action','Confirmación de camión','reason',t,'before',null,'after',null,'at','2026-12-18T10:00:00Z') order by i) from unnest(confirmed) with ordinality c(t,i)),'[]'::jsonb))
  ||case when capacity is null then '{}'::jsonb else jsonb_build_object('trailerCapacity',capacity::jsonb) end$$;
grant execute on function public.t_save(int,jsonb),public.plan(text,text,text,int,int,int,text),public.doc(jsonb[],text[],text,text) to authenticated;

-- Agrega una asignacion a lo ya guardado y, si se pide, confirma su camion.
create function public.t_add(who int,p jsonb,confirm boolean default false,vehicles jsonb default '{}') returns text language plpgsql as $$
declare base jsonb; truck text:=p->>'trailer';
begin
 perform public.t_claims(who);
 base:=public.f2_eval_session_load('2026-12-01')->'payload';
 if base is null or jsonb_typeof(base)<>'object' then base:=public.doc('{}'::jsonb[],'{}','[]'); end if;
 base:=jsonb_set(base,'{plans}',(base->'plans')||jsonb_build_array(p));
 if not (base->'trailers') ? truck then base:=jsonb_set(base,'{trailers}',(base->'trailers')||to_jsonb(truck)); end if;
 if confirm then base:=jsonb_set(base,'{history}',(base->'history')||jsonb_build_object('sequence',jsonb_array_length(base->'history')+1,'action','Confirmación de camión','reason',truck,'before',null,'after',null,'at','2026-12-18T10:00:00Z')); end if;
 if vehicles<>'{}'::jsonb then base:=base||jsonb_build_object('trailerVehicles',coalesce(base->'trailerVehicles','{}'::jsonb)||vehicles); end if;
 return public.t_save(who,base);
exception when others then return sqlerrm;
end$$;
grant execute on function public.t_add(int,jsonb,boolean,jsonb) to authenticated;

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
-- Sin 'units' no se puede eludir el control de cantidades originales en una linea con equivalencia (20 aves, 2 jabas).
insert into public.results select '05j_mixta_unidades_infladas',public.t_save(1,public.doc(array[public.plan('x1','ar','T1',1,null,null,'{"m":0,"h":0,"s":100}'),public.plan('x2','ar','T2',1)]));
insert into public.results select '05k_mixta_nueva_sin_unidades',public.t_save(1,public.doc(array[public.plan('x1','ar','T1',1,null,null,'{"m":0,"h":0,"s":10}'),public.plan('x2','ar','T2',1)]));
insert into public.results select '05l_solo_jabas',public.t_save(1,public.doc(array[public.plan('x2','ar','T2',2)]));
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
-- Autorizacion: el acceso solo, otra jornada y otra sede no confirman; si guardan borradores.
insert into public.results select '21_solo_acceso_borrador',public.t_add(3,public.plan('x3','g','T4',1,null,null,'{"m":0,"h":0,"s":6}'));
insert into public.results select '22_solo_acceso_confirma',public.t_add(3,public.plan('x4','g','T4S',1,null,null,'{"m":0,"h":0,"s":6}'),true);
insert into public.results select '23_miembro_de_otra_jornada',public.t_add(4,public.plan('x5','g','T4J',1,null,null,'{"m":0,"h":0,"s":6}'),true);
insert into public.results select '24_sin_acceso_a_la_jornada',public.t_add(8,public.plan('x6','g','T4K',1,null,null,'{"m":0,"h":0,"s":6}'),true);
insert into public.results select '25_miembro_de_otra_sede',public.t_add(5,public.plan('x7','g','T4M',1,null,null,'{"m":0,"h":0,"s":1}'),true);
insert into public.results select '26_estado_solo_acceso',split_part(public.t_status(3),';',1);
insert into public.results select '27_estado_sin_jornada',public.t_status(8);
insert into public.results select '28_estado_miembro_otra_sede',public.t_status(5);
insert into public.results select '29_estado_supervisor_otra_sede',public.t_status(6);
insert into public.results select '29b_estado_otra_jornada',public.t_status(8,'2026-12-02');
-- Misma referencia en otra sede es otro camion.
insert into public.results select '30_otra_sede_misma_referencia',public.t_add(6,public.plan('s1','g','T1',1,null,null,'{"m":0,"h":0,"s":6}'),true);
-- Jornada compartida: la carga de dos operadores se confirma completa en una sola operacion.
insert into public.results select '31_compartida_carga',public.t_add(7,public.plan('e7','g','T5',1,null,null,'{"m":0,"h":0,"s":3}'));
insert into public.results select '32_compartida_confirma',public.t_add(2,public.plan('f2','g','T5',1,null,null,'{"m":0,"h":0,"s":3}'),true);
reset role; reset session authorization;
insert into public.results select '33_compartida_completa',count(*)::text from f2_eval_private.session_current s,jsonb_array_elements(s.payload->'plans') p
 where s.actor='70000000-0000-4000-8000-000000000002' and p->>'trailer'='T5';
set session authorization authenticator; set role authenticated;
-- Vehiculo del maestro como identidad, con cualquier referencia visible.
insert into public.results select '34_vehiculo_inexistente',public.t_add(1,public.plan('r2','r','T6',1,null,null,'{"m":0,"h":0,"s":5}'),false,'{"T6":"f1000000-0000-4000-8000-000000000009"}');
insert into public.results select '35_vehiculo_tracto',public.t_add(1,public.plan('r2','r','T6',1,null,null,'{"m":0,"h":0,"s":5}'),false,'{"T6":"f1000000-0000-4000-8000-000000000002"}');
insert into public.results select '35b_vehiculo_inactivo',public.t_add(1,public.plan('r2','r','T6',1,null,null,'{"m":0,"h":0,"s":5}'),false,'{"T6":"f1000000-0000-4000-8000-000000000003"}');
insert into public.results select '36_vehiculo_confirma',public.t_add(1,public.plan('r3','r','ABC-123',1,null,null,'{"m":0,"h":0,"s":10}'),true,'{"ABC-123":"f1000000-0000-4000-8000-000000000001"}');
insert into public.results select '37_mismo_vehiculo_otra_referencia',public.t_add(3,public.plan('r4','r','OTRA-REF',1,null,null,'{"m":0,"h":0,"s":5}'),false,'{"OTRA-REF":"f1000000-0000-4000-8000-000000000001"}');
insert into public.results select '38_vehiculo_repetido',public.t_add(1,public.plan('r5','r','T8',1,null,null,'{"m":0,"h":0,"s":5}'),false,'{"T8":"f1000000-0000-4000-8000-000000000001"}');
insert into public.results select '38b_vehiculo_confirmado_no_cambia',public.t_add(1,public.plan('r6','r','T8',1,null,null,'{"m":0,"h":0,"s":5}'),false,'{"ABC-123":"f1000000-0000-4000-8000-000000000004"}');
-- Pollo en unidades con la densidad de la compra (8): 10 machos y 5 hembras son 2 + 1 jabas.
insert into public.results select '39_pollo_jabas_mal',public.t_add(1,public.plan('q1','q','T7',2,2,1,'{"m":10,"h":5,"s":0}'));
insert into public.results select '40_pollo_excede',public.t_add(1,public.plan('q1','q','T7',3,2,1,'{"m":11,"h":5,"s":0}'));
insert into public.results select '41_pollo',public.t_add(1,public.plan('q1','q','T7',3,2,1,'{"m":10,"h":5,"s":0}'));
insert into public.results select '42_densidad_ambigua',public.t_add(1,public.plan('am1','am','T7',2));
insert into public.results select '43_compra_anulada',public.t_add(1,public.plan('se1','se','T7',2));
insert into public.results select '43b_densidad_distinta_por_sexo',public.t_add(1,public.plan('di1','di','T7',2));
insert into public.results select '43c_falta_compra_de_un_sexo',public.t_add(1,public.plan('sm1','sm','T7',2));
insert into public.results select '43d_pollo_sin_sexo',public.t_add(1,public.plan('sg1','sg','T7',2));
insert into public.results select '43e_ave_roja_es_gallina',public.t_add(1,public.plan('ar1','ar','T7',2,null,null,'{"m":0,"h":0,"s":20}'));
-- Consultas: solo los campos necesarios y solo a quien corresponde.
insert into public.results select '44_densidades',public.t_densities(1);
insert into public.results select '44b_densidades_sin_jornada',public.t_densities(8);
insert into public.results select '45_vehiculos_operador',public.t_vehicles(2);
insert into public.results select '46_vehiculos_supervisor',public.t_vehicles(1);
insert into public.results select '47_vehiculos_solo_acceso',public.t_vehicles(3);
insert into public.results select '48_vehiculos_otra_jornada',public.t_vehicles(4);
insert into public.results select '49_vehiculos_sin_jornada',public.t_vehicles(8);
insert into public.results select '50_vehiculos_otra_sede',public.t_vehicles(5);
reset role; reset session authorization;
-- Asignaciones guardadas antes del control (sin 'units'), mezcladas con otras que si lo traen: la confirmacion las
-- suma en unidades de origen. Se insertan sin disparadores, como datos previos.
create function public.t_legacy(a jsonb) returns text language plpgsql as $f$
begin
 alter table f2_eval_private.session_current disable trigger user;
 update f2_eval_private.session_current set payload=jsonb_set(jsonb_set(payload,'{plans}',
   (select coalesce(jsonb_agg(p),'[]'::jsonb) from jsonb_array_elements(payload->'plans') p where p->>'trailer'<>'LEG')||a),
   '{trailers}',case when payload->'trailers' ? 'LEG' then payload->'trailers' else (payload->'trailers')||'"LEG"'::jsonb end)
  where actor='70000000-0000-4000-8000-000000000006';
 alter table f2_eval_private.session_current enable trigger user;
 return 'OK';
end$f$;
create function public.t_confirm(who int,truck text) returns text language plpgsql as $f$
declare base jsonb;
begin
 perform public.t_claims(who);
 base:=public.f2_eval_session_load('2026-12-01')->'payload';
 base:=jsonb_set(base,'{history}',(base->'history')||jsonb_build_object('sequence',jsonb_array_length(base->'history')+1,'action','Confirmación de camión','reason',truck,'before',null,'after',null,'at','2026-12-18T10:00:00Z'));
 return public.t_save(who,base);
exception when others then return sqlerrm;
end$f$;
grant execute on function public.t_confirm(int,text) to authenticated;
select public.t_legacy(jsonb_build_array(public.plan('l1','ar','LEG',1,null,null,'{"m":0,"h":0,"s":100}'),public.plan('l2','ar','LEG',1)));
set session authorization authenticator; set role authenticated;
insert into public.results select '50b_confirma_mixta_excedida',public.t_confirm(6,'LEG');
reset role; reset session authorization;
select public.t_legacy(jsonb_build_array(public.plan('l1','ar','LEG',1,null,null,'{"m":0,"h":0,"s":10}'),public.plan('l2','ar','LEG',1)));
set session authorization authenticator; set role authenticated;
insert into public.results select '50c_confirma_mixta_dentro',public.t_confirm(6,'LEG');
reset role; reset session authorization;
-- Anonimos y servicio no ejecutan nada; autenticados solo las tres consultas; ninguno lee las tablas de origen.
insert into public.results select '51_concesiones',string_agg(split_part(split_part(f,'f2_eval_',2),'(',1)||':'||r,',' order by f,r)
 from unnest(array['anon','authenticated','service_role']) r, unnest(array['public.f2_eval_truck_status(date)','public.f2_eval_line_densities(date,jsonb)','public.f2_eval_vehicles(date)','public.f2_eval_actor_site(uuid)','public.f2_eval_vehicle_active(text)','public.f2_eval_vehicle_list()','public.f2_eval_purchase_densities(date,text,boolean,boolean)']) f where has_function_privilege(r,f,'execute');
insert into public.results select '52_tablas',count(*)::text from unnest(array['anon','authenticated','f2_eval_executor']) r,
 unnest(array['public.sites','public.site_users','public.fleet_units','public.purchase_orders','public.purchase_order_items']) tb where has_table_privilege(r,tb,'select');
do $$declare got text; begin
 select string_agg(k||'='||v,' ' order by k collate "C") into got from public.results;
 if got<>'01_gallina_repartida=OK 02_gallina_excede=EVAL_ORDER_LIMIT 03_jabas_mal=EVAL_ORDER_UNITS 04_pavo=OK 05_pavo_impar=OK 05a_sin_referencia=EVAL_ORDER_UNVERIFIED 05b_gallina_sin_unidades=EVAL_ORDER_UNITS 05c_excede_macho=EVAL_ORDER_LIMIT 05d_sin_equivalencia=EVAL_ORDER_LIMIT 05e_gallina_roja=OK 05f_pavo_por_sexo=OK 05g_pavo_reparto=OK 05h_pavo_excede_sexo=EVAL_ORDER_LIMIT 05i_pavo_jabas_mal=EVAL_ORDER_UNITS 05j_mixta_unidades_infladas=EVAL_ORDER_UNITS 05k_mixta_nueva_sin_unidades=EVAL_ORDER_UNITS 05l_solo_jabas=EVAL_ORDER_UNITS 06_vacio=EVAL_TRUCK_EMPTY 08_confirma_con_exceso=OK 09_cambia=EVAL_TRUCK_CONFIRMED 10_retira=EVAL_TRUCK_CONFIRMED 11_agrega=EVAL_TRUCK_CONFIRMED 12_salida=EVAL_TRUCK_CONFIRMED 13_otro_camion=OK 14_borrador_2=OK 15_excede_saldo=EVAL_CONFIRM_BALANCE 16_saldo_exacto=OK 17_camion_con_carga_ajena=EVAL_TRUCK_SHARED 18_carga_confirmado=EVAL_TRUCK_TAKEN 19_confirma_confirmado=EVAL_TRUCK_TAKEN 20_estado=true;T1:5:true,T2:1:false 21_solo_acceso_borrador=OK 22_solo_acceso_confirma=EVAL_CONFIRM_DENIED 23_miembro_de_otra_jornada=EVAL_CONFIRM_DENIED 24_sin_acceso_a_la_jornada=EVAL_DENIED 25_miembro_de_otra_sede=EVAL_CONFIRM_DENIED 26_estado_solo_acceso=false 27_estado_sin_jornada=EVAL_DENIED 28_estado_miembro_otra_sede=EVAL_DENIED 29_estado_supervisor_otra_sede=true;- 29b_estado_otra_jornada=true;- 30_otra_sede_misma_referencia=OK 31_compartida_carga=OK 32_compartida_confirma=OK 33_compartida_completa=2 34_vehiculo_inexistente=EVAL_VEHICLE_UNKNOWN 35_vehiculo_tracto=EVAL_VEHICLE_UNKNOWN 35b_vehiculo_inactivo=EVAL_VEHICLE_UNKNOWN 36_vehiculo_confirma=OK 37_mismo_vehiculo_otra_referencia=EVAL_TRUCK_TAKEN 38_vehiculo_repetido=EVAL_VEHICLE_DUPLICATE 38b_vehiculo_confirmado_no_cambia=EVAL_TRUCK_CONFIRMED 39_pollo_jabas_mal=EVAL_ORDER_UNITS 40_pollo_excede=EVAL_ORDER_LIMIT 41_pollo=OK 42_densidad_ambigua=EVAL_ORDER_LIMIT 43_compra_anulada=EVAL_ORDER_LIMIT 43b_densidad_distinta_por_sexo=EVAL_ORDER_LIMIT 43c_falta_compra_de_un_sexo=EVAL_ORDER_LIMIT 43d_pollo_sin_sexo=EVAL_ORDER_LIMIT 43e_ave_roja_es_gallina=OK 44_densidades=Dispar=[8]:densities+female+male+supplier;Redondos=[8]:densities+female+male+supplier;Rocio=[8, 9]:densities+female+male+supplier;Solo Macho=[]:densities+female+male+supplier 44b_densidades_sin_jornada=EVAL_DENIED 45_vehiculos_operador=ABC-123:0:capacity+id+plate,CAP-140:140:capacity+id+plate 46_vehiculos_supervisor=ABC-123:0:capacity+id+plate,CAP-140:140:capacity+id+plate 47_vehiculos_solo_acceso=EVAL_DENIED 48_vehiculos_otra_jornada=EVAL_DENIED 49_vehiculos_sin_jornada=EVAL_DENIED 50_vehiculos_otra_sede=EVAL_DENIED 50b_confirma_mixta_excedida=EVAL_CONFIRM_BALANCE 50c_confirma_mixta_dentro=OK 51_concesiones=line_densities:authenticated,truck_status:authenticated,vehicles:authenticated 52_tablas=0' then
  raise exception 'TRUCK_CONFIRM_FAIL %',got; end if;
 raise notice 'TRUCK_CONFIRM_PASS %',got;
end$$;
