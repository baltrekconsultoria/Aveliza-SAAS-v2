\set ON_ERROR_STOP on
-- LOCAL QA ONLY. Synthetic limits and compatibility are not operational policy.
do $$ begin if current_database()<>'f56a7qa' or current_setting('port')<>'58492' or inet_server_addr()<>'127.0.0.1'::inet or not exists(select 1 from public.f56a7_qa_marker) then raise exception 'isolated QA required'; end if; end $$;
insert into public.routes(id,purchase_order_id,destination_id,version,status) values('00000000-0000-0000-0000-000000000012','00000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000006',1,'scheduled');
insert into public.purchase_order_items(id,purchase_order_id) values('00000000-0000-0000-0000-000000000014','00000000-0000-0000-0000-000000000004');
insert into public.route_lines(id,route_id,purchase_order_item_id) values('00000000-0000-0000-0000-000000000013','00000000-0000-0000-0000-000000000012','00000000-0000-0000-0000-000000000014');
insert into f56_planning.demands(id,source_system,source_order_id,source_line_id,component,unit) values
 ('30000000-0000-0000-0000-000000000010','SYNTHETIC_QA','pedido-ficticio-mh','linea-ficticia-mh','MALE','JABAS'),
 ('30000000-0000-0000-0000-000000000011','SYNTHETIC_QA','pedido-ficticio-mh','linea-ficticia-mh','FEMALE','JABAS');
insert into f56_planning.reference_scopes(actor_id,operational_date,operation,kind,reference,expires_at)
select '00000000-0000-0000-0000-000000000001','2026-01-01',o.operation,k.kind,k.reference,clock_timestamp()+interval '1 day' from (values
 ('demand','30000000-0000-0000-0000-000000000010'),('demand','30000000-0000-0000-0000-000000000011'),
 ('route','00000000-0000-0000-0000-000000000012'),('route_line','00000000-0000-0000-0000-000000000013'),('purchase_item','00000000-0000-0000-0000-000000000014')
) k(kind,reference) cross join (values ('READ'),('WRITE')) o(operation);
create table f56_planning.qa_limits(kind text not null,reference text not null,quantity numeric not null check(quantity>=0),version integer not null check(version>0),primary key(kind,reference));
insert into f56_planning.qa_limits values
 ('demand','30000000-0000-0000-0000-000000000009',30,1),('demand','30000000-0000-0000-0000-000000000010',20,1),('demand','30000000-0000-0000-0000-000000000011',15,1),
 ('route_line','00000000-0000-0000-0000-000000000003',25,1),('route_line','00000000-0000-0000-0000-000000000013',10,1),
 ('resource','QA-A',15,1),('resource','QA-B',10,1);
alter table f56_planning.qa_limits enable row level security;
create policy f56a8_fixture_select on f56_planning.qa_limits for select to authenticated using(true);
create policy f56a8_fixture_update on f56_planning.qa_limits for update to authenticated using(true) with check(true);
grant select,update on f56_planning.qa_limits to authenticated;
create table f56_planning.qa_compatibility(demand_id uuid not null,route_line_id uuid not null,version integer not null check(version>0),primary key(demand_id,route_line_id));
insert into f56_planning.qa_compatibility select d.id,r.id,1 from (values('30000000-0000-0000-0000-000000000009'::uuid),('30000000-0000-0000-0000-000000000010'::uuid),('30000000-0000-0000-0000-000000000011'::uuid)) d(id) cross join (values('00000000-0000-0000-0000-000000000003'::uuid),('00000000-0000-0000-0000-000000000013'::uuid)) r(id);
alter table f56_planning.qa_compatibility enable row level security;
create policy f56a8_fixture_select on f56_planning.qa_compatibility for select to authenticated using(true);
create policy f56a8_fixture_update on f56_planning.qa_compatibility for update to authenticated using(true) with check(true);
grant select,update on f56_planning.qa_compatibility to authenticated;
create function public.f56a8_qa_save(p_request uuid,p_day date,p_items jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_dist jsonb; v_assignment jsonb; lim record; item jsonb;
begin
 if current_database()<>'f56a7qa' or current_setting('port')<>'58492' or p_day<>'2026-01-01'::date then raise exception 'qa.only' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(31856,3);
 perform f56_planning.check_batch_scope(p_day,p_items);
 for item in select x from jsonb_array_elements(p_items) x loop
  for v_dist in select x from jsonb_array_elements(item->'distributions') x loop
   perform 1 from f56_planning.qa_compatibility c where c.demand_id=(v_dist->>'demand_id')::uuid and c.route_line_id=(v_dist->>'route_line_id')::uuid and c.version::text=v_dist->>'compatibility_version' for share;
   if not found then raise exception 'qa.incompatible_or_stale' using errcode='23514'; end if;
   if not exists(select 1 from f56_planning.demands x where x.id=(v_dist->>'demand_id')::uuid and x.unit='JABAS') then raise exception 'qa.unit_not_accredited' using errcode='23514'; end if;
   for lim in select * from f56_planning.qa_limits where (kind='demand' and reference=v_dist->>'demand_id') or (kind='route_line' and reference=v_dist->>'route_line_id') order by kind,reference for share loop
    if (case lim.kind when 'demand' then v_dist->>'demand_version' else v_dist->>'supply_version' end) is distinct from lim.version::text then raise exception 'qa.stale_source' using errcode='40001'; end if;
   end loop;
   if (select count(*) from f56_planning.qa_limits where (kind='demand' and reference=v_dist->>'demand_id') or (kind='route_line' and reference=v_dist->>'route_line_id'))<>2 then raise exception 'qa.limit_missing' using errcode='42501'; end if;
   for v_assignment in select x from jsonb_array_elements(v_dist->'assignments') x loop
    if v_assignment->>'resource_system'<>'SYNTHETIC_QA' then raise exception 'qa.stale_capacity' using errcode='40001'; end if;
    perform 1 from f56_planning.qa_limits l where l.kind='resource' and l.reference=v_assignment->>'resource_id' and l.version::text=v_assignment->>'capacity_version' for share;
    if not found then raise exception 'qa.stale_capacity' using errcode='40001'; end if;
   end loop;
  end loop;
 end loop;
 -- Compare latest committed snapshots for other programs with the entire proposed batch.
 for lim in select * from f56_planning.qa_limits order by kind,reference for share loop
  if (with proposed as (
    select d->>'demand_id' demand_id,d->>'route_line_id' route_line_id,(d->>'quantity')::numeric quantity,d->'assignments' assignments
    from jsonb_array_elements(p_items) i cross join lateral jsonb_array_elements(i->'distributions') d
   ), existing as (
    select d.demand_id::text,d.route_line_id::text,d.quantity,coalesce((select jsonb_agg(jsonb_build_object('resource_id',a.resource_id,'quantity',a.quantity)) from f56_planning.assignments a where a.program_id=d.program_id and a.revision=d.revision and a.distribution_id=d.id),'[]'::jsonb) assignments
    from f56_planning.distributions d join f56_planning.programs p on p.id=d.program_id join f56_planning.days dy on dy.id=p.day_id
    where dy.operational_date=p_day and d.revision=(select max(r.revision) from f56_planning.revisions r where r.program_id=p.id)
      and not exists(select 1 from jsonb_array_elements(p_items) i where (i->>'id')::uuid=p.id)
   ), all_rows as (select * from proposed union all select * from existing)
   select coalesce(sum(case when lim.kind='demand' and demand_id=lim.reference then quantity when lim.kind='route_line' and route_line_id=lim.reference then quantity when lim.kind='resource' then coalesce((select sum((a->>'quantity')::numeric) from jsonb_array_elements(assignments) a where a->>'resource_id'=lim.reference),0) else 0 end),0) from all_rows)>lim.quantity then
   raise exception 'qa.accumulated_limit' using errcode='23514';
  end if;
 end loop;
 return f56_planning.authorized_save_batch(p_request,p_day,p_items);
end $$;
revoke all on function public.f56a8_qa_save(uuid,date,jsonb) from public,anon,service_role;
grant execute on function public.f56a8_qa_save(uuid,date,jsonb) to authenticated;
