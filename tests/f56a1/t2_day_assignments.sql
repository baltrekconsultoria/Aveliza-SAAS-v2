-- Distribucion de pedidos y rutas (20261216290000). Se incluye desde evaluation_order_limits.sql con datos sinteticos.
alter table public.profiles add column display_name text;
alter table public.routes add column code text,add column fleet_unit_plate_snapshot text,add column departure_order int,add column route_date date,add column status text;
alter table net09_t1_private.route_grants add primary key(profile_id,route_id);
-- ...9 superior (administrador), ...8 supervisor, ...7 pesador.
update public.profiles set role='administrator',display_name='Superior' where id='70000000-0000-4000-8000-000000000009';
insert into public.profiles(id,is_active,display_name) values ('70000000-0000-4000-8000-000000000008',true,'Supervisor'),('70000000-0000-4000-8000-000000000007',true,'Pesador');
insert into auth.sessions values ('71000000-0000-4000-8000-000000000008','70000000-0000-4000-8000-000000000008',now()+interval '1 hour'),('71000000-0000-4000-8000-000000000007','70000000-0000-4000-8000-000000000007',now()+interval '1 hour');
delete from t2.operational_duties;
insert into t2.operational_duties(profile_id,duty_code) values ('70000000-0000-4000-8000-000000000009','T2_SUPERIOR'),('70000000-0000-4000-8000-000000000008','T2_SUPERVISOR'),('70000000-0000-4000-8000-000000000007','T2_PESADOR');
-- El listado global solo lo tiene el administrador.
create or replace function persist07_sales_api.can_read_orders() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles p where p.id=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid and p.role='administrator')
$$;
insert into public.routes(id,code,purchase_order_id,fleet_unit_plate_snapshot,departure_order,route_date,status) select ('75000000-0000-4000-8000-00000000000'||n)::uuid,'R'||n,'76000000-0000-4000-8000-000000000001','PLACA',n,
 (statement_timestamp() at time zone 'America/Lima')::date+case when n=3 then 1 else 0 end,'scheduled' from generate_series(1,3) n;

\ir ../../supabase/candidates/20261216290000_t2_day_assignments.sql

create function public.t_as(who int,q text) returns text language plpgsql as $$
declare r text;
begin
 perform set_config('request.jwt.claims',format('{"sub":"70000000-0000-4000-8000-00000000000%s","session_id":"71000000-0000-4000-8000-00000000000%s","exp":4102444800,"role":"authenticated","aud":"authenticated","is_anonymous":false}',who,who),true);
 execute replace(q,'TODAY',((statement_timestamp() at time zone 'America/Lima')::date)::text) into r; return r;
exception when others then return sqlerrm;
end$$;
grant execute on function public.t_as(int,text) to authenticated;
\set assign 'select public.f2_assign_day(''TODAY'',''70000000-0000-4000-8000-00000000000%s'',%L,%L,%s)::text'
create function public.t_assign(who int,target int,orders text,routes text,revoke boolean default false) returns text language sql as $$
 select public.t_as(who,format('select public.f2_assign_day(''TODAY'',''70000000-0000-4000-8000-00000000000%s'',%L,%L,%L)::text',target,orders,routes,revoke))$$;
grant execute on function public.t_assign(int,int,text,text,boolean) to authenticated;
truncate public.t2_results;
delete from f2_eval_private.day_members;
set session authorization authenticator; set role authenticated;
insert into public.t2_results select 'a01_sin_jornada',public.t_assign(9,8,'{11,12}','{}');
insert into public.t2_results select 'a02_abre',public.t_as(9,$q$select public.f2_eval_open_day('TODAY')::text$q$);
insert into public.t2_results select 'a03_lista_superior',public.t_as(9,$q$select public.f2_can_list_day('TODAY')::text$q$);
insert into public.t2_results select 'a04_lista_supervisor',public.t_as(8,$q$select public.f2_can_list_day('TODAY')::text$q$);
insert into public.t2_results select 'a05_superior_habilita',public.t_assign(9,8,'{11,12}','{75000000-0000-4000-8000-000000000001}');
insert into public.t2_results select 'a06_ruta_otro_dia',public.t_assign(9,8,'{}','{75000000-0000-4000-8000-000000000003}');
insert into public.t2_results select 'a07_supervisor_reparte',public.t_assign(8,7,'{11}','{75000000-0000-4000-8000-000000000001}');
insert into public.t2_results select 'a08_pedido_no_tenido',public.t_assign(8,7,'{13}','{}');
insert into public.t2_results select 'a09_ruta_no_tenida',public.t_assign(8,7,'{}','{75000000-0000-4000-8000-000000000002}');
insert into public.t2_results select 'a10_supervisor_no_sube',public.t_assign(8,9,'{11}','{}');
insert into public.t2_results select 'a11_pesador_no_reparte',public.t_assign(7,7,'{11}','{}');
insert into public.t2_results select 'a12_pesador_no_consulta',public.t_as(7,$q$select public.f2_day_assignments('TODAY')::text$q$);
insert into public.t2_results select 'a13_equipo_supervisor',public.t_as(8,$q$select (select string_agg((x->>'name')||':'||(x->>'orders')||':'||(x->>'routes'),',') from jsonb_array_elements(public.f2_day_assignments('TODAY')->'team') x)$q$);
insert into public.t2_results select 'a14_pesador_lee_suyo',public.t_as(7,$q$select public.p07_verified_order_scope_v1('TODAY','11')::text$q$);
insert into public.t2_results select 'a15_pesador_no_lee_otro',public.t_as(7,$q$select public.p07_verified_order_scope_v1('TODAY','12')::text$q$);
insert into public.t2_results select 'a16_retira',public.t_assign(8,7,'{11}','{75000000-0000-4000-8000-000000000001}',true);
insert into public.t2_results select 'a17_tras_retiro',public.t_as(7,$q$select public.p07_verified_order_scope_v1('TODAY','11')::text$q$);
reset role; reset session authorization;
do $$declare got text; begin
 select string_agg(k||'='||v,' ' order by k) into got from public.t2_results;
 if got<>'a01_sin_jornada=ASSIGN_DENIED a02_abre=3 a03_lista_superior=true a04_lista_supervisor=false a05_superior_habilita={"orders": 2, "routes": 1} a06_ruta_otro_dia=ASSIGN_NOT_HELD a07_supervisor_reparte={"orders": 1, "routes": 1} a08_pedido_no_tenido=ASSIGN_NOT_HELD a09_ruta_no_tenida=ASSIGN_NOT_HELD a10_supervisor_no_sube=ASSIGN_DENIED a11_pesador_no_reparte=ASSIGN_DENIED a12_pesador_no_consulta=ASSIGN_DENIED a13_equipo_supervisor=Pesador:1:1 a14_pesador_lee_suyo=true a15_pesador_no_lee_otro=false a16_retira={"orders": 1, "routes": 1} a17_tras_retiro=false'
  or (select count(*) from p07_verified_scope.assignment_log)<>7 then raise exception 'T2_ASSIGN_FAIL %',got; end if;
 raise notice 'T2_ASSIGN_PASS %',got;
end$$;
\ir ../../supabase/candidates/20261216290000_t2_day_assignments.rollback.sql
do $$begin
 if to_regprocedure('public.f2_assign_day(date,uuid,text[],uuid[],boolean)') is not null or to_regprocedure('public.f2_day_team(date)') is not null then raise exception 'T2_ASSIGN_ROLLBACK_FAIL'; end if;
 raise notice 'T2_ASSIGN_ROLLBACK_PASS';
end$$;
