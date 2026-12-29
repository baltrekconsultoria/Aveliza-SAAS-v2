-- Internal transaction primitives only. The actor argument is NOT authentication.
-- No application role may execute these functions; a future authorized boundary
-- must establish actor, scopes, capture protection, and a shared lock protocol.
create function f56_planning.save_batch(p_actor uuid, p_request uuid, p_day date, p_items jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_day uuid; v_old f56_planning.receipts%rowtype; v_item jsonb; v_dist jsonb; v_assignment jsonb;
  v_program uuid; v_revision bigint; v_expected bigint; v_total numeric; v_result jsonb := '[]'::jsonb;
  v_payload jsonb; v_response jsonb; v_route public.routes%rowtype; v_line public.route_lines%rowtype;
begin
  if p_actor is null or p_request is null or p_day is null or jsonb_typeof(p_items) is distinct from 'array'
     or jsonb_array_length(p_items) not between 1 and 20 then
    raise exception 'planning.invalid_batch' using errcode='22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p_items) x group by x->>'id' having x->>'id' is null or count(*) > 1) then
    raise exception 'planning.duplicate_program' using errcode='22023';
  end if;
  -- F54A pattern: serialize the request before checking its receipt, including
  -- simultaneous retries across days. Hash collisions only serialize extra work.
  perform pg_advisory_xact_lock(hashtextextended(p_actor::text || ':' || p_request::text, 0));
  v_payload := jsonb_build_object('day', p_day, 'items', p_items);
  select * into v_old from f56_planning.receipts where actor_id=p_actor and request_id=p_request;
  if found then
    if v_old.request_payload <> v_payload then raise exception 'planning.idempotency_conflict' using errcode='22023'; end if;
    return v_old.response_payload || jsonb_build_object('replayed',true);
  end if;
  insert into f56_planning.days(id,operational_date) values(gen_random_uuid(),p_day)
    on conflict(operational_date) do nothing;
  select id into v_day from f56_planning.days where operational_date=p_day for update;
  -- Stable program order follows F54A and serializes all writers in the day.
  for v_item in select x from jsonb_array_elements(p_items) x order by x->>'id' loop
    if jsonb_typeof(v_item) <> 'object' or jsonb_typeof(v_item->'expected') is distinct from 'number'
       or (v_item->>'expected') !~ '^(0|[1-9][0-9]*)$'
       or jsonb_typeof(v_item->'distributions') is distinct from 'array'
       or jsonb_array_length(v_item->'distributions') > 100 then
      raise exception 'planning.invalid_program' using errcode='22023';
    end if;
    v_program := (v_item->>'id')::uuid; v_expected := (v_item->>'expected')::bigint;
    insert into f56_planning.programs(id,day_id) values(v_program,v_day) on conflict(id) do nothing;
    perform 1 from f56_planning.programs where id=v_program and day_id=v_day for update;
    if not found then raise exception 'planning.program_day_conflict' using errcode='23514'; end if;
    select coalesce(max(revision),0) into v_revision from f56_planning.revisions where program_id=v_program;
    if v_revision <> v_expected then raise exception 'planning.stale_revision' using errcode='40001'; end if;
    v_revision := v_revision + 1;
    insert into f56_planning.revisions(program_id,revision,actor_id) values(v_program,v_revision,p_actor);
    for v_dist in select x from jsonb_array_elements(v_item->'distributions') x order by x->>'id' loop
      if jsonb_typeof(v_dist->'assignments') is distinct from 'array' or jsonb_array_length(v_dist->'assignments') > 100
         or jsonb_typeof(v_dist->'quantity') is distinct from 'number'
         or (v_dist->>'quantity')::numeric <= 0 or scale((v_dist->>'quantity')::numeric) > 3 then
        raise exception 'planning.invalid_distribution' using errcode='22023';
      end if;
      -- Lock authoritative T1 rows through commit; FK existence alone is not a link.
      select * into v_route from public.routes where id=(v_dist->>'route_id')::uuid for share;
      if not found or v_route.version is distinct from (v_dist->>'route_version')::integer
         or v_route.destination_id is distinct from (v_dist->>'destination_id')::uuid
         or v_route.purchase_order_id is distinct from (v_dist->>'purchase_order_id')::uuid
         or v_route.status in ('cancelled','annulled') then
        raise exception 'planning.route_conflict' using errcode='23514';
      end if;
      select * into v_line from public.route_lines where id=(v_dist->>'route_line_id')::uuid for share;
      if not found or v_line.route_id is distinct from v_route.id
         or v_line.purchase_order_item_id is distinct from (v_dist->>'purchase_order_item_id')::uuid then
        raise exception 'planning.route_line_conflict' using errcode='23514';
      end if;
      perform 1 from public.purchase_order_items where id=v_line.purchase_order_item_id and purchase_order_id=v_route.purchase_order_id for share;
      if not found then raise exception 'planning.purchase_line_conflict' using errcode='23514'; end if;
      insert into f56_planning.distributions(id,program_id,revision,demand_id,quantity,route_id,route_line_id,purchase_order_id,purchase_order_item_id,destination_id,route_version)
      values((v_dist->>'id')::uuid,v_program,v_revision,(v_dist->>'demand_id')::uuid,(v_dist->>'quantity')::numeric,
        v_route.id,v_line.id,v_route.purchase_order_id,v_line.purchase_order_item_id,v_route.destination_id,v_route.version);
      v_total := 0;
      for v_assignment in select x from jsonb_array_elements(v_dist->'assignments') x order by x->>'id' loop
        if jsonb_typeof(v_assignment->'quantity') is distinct from 'number'
           or (v_assignment->>'quantity')::numeric <= 0 or scale((v_assignment->>'quantity')::numeric) > 3 then
          raise exception 'planning.invalid_assignment' using errcode='22023';
        end if;
        v_total := v_total + (v_assignment->>'quantity')::numeric;
        insert into f56_planning.assignments(id,program_id,revision,distribution_id,resource_system,resource_id,quantity,sequence)
        values((v_assignment->>'id')::uuid,v_program,v_revision,(v_dist->>'id')::uuid,
          v_assignment->>'resource_system',v_assignment->>'resource_id',(v_assignment->>'quantity')::numeric,(v_assignment->>'sequence')::integer);
      end loop;
      if v_total > (v_dist->>'quantity')::numeric then raise exception 'planning.assignment_exceeds_distribution' using errcode='23514'; end if;
    end loop;
    v_result := v_result || jsonb_build_array(jsonb_build_object('program',v_program,'revision',v_revision));
  end loop;
  v_response := jsonb_build_object('items',v_result,'replayed',false);
  insert into f56_planning.receipts(actor_id,request_id,day_id,request_payload,response_payload)
    values(p_actor,p_request,v_day,v_payload,v_response);
  insert into f56_planning.receipt_revisions(actor_id,request_id,day_id,program_id,revision)
    select p_actor,p_request,v_day,(x->>'program')::uuid,(x->>'revision')::bigint from jsonb_array_elements(v_result) x;
  return v_response;
end $$;

create function f56_planning.read_receipt(p_actor uuid,p_request uuid,p_day date)
returns jsonb language sql stable security invoker set search_path='' as $$
  select r.response_payload from f56_planning.receipts r join f56_planning.days d on d.id=r.day_id
   where r.actor_id=p_actor and r.request_id=p_request and d.operational_date=p_day
$$;

create function f56_planning.read_program(p_day date,p_program uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
  select jsonb_build_object('program',p.id,'day',d.operational_date,'revision',r.revision,
    'distributions',coalesce((select jsonb_agg(to_jsonb(x) || jsonb_build_object('assignments',
      coalesce((select jsonb_agg(to_jsonb(a) order by a.sequence,a.id) from f56_planning.assignments a
        where a.program_id=x.program_id and a.revision=x.revision and a.distribution_id=x.id),'[]'::jsonb)) order by x.id)
      from f56_planning.distributions x where x.program_id=r.program_id and x.revision=r.revision),'[]'::jsonb))
  from f56_planning.programs p join f56_planning.days d on d.id=p.day_id
  join lateral (select * from f56_planning.revisions where program_id=p.id order by revision desc limit 1) r on true
  where p.id=p_program and d.operational_date=p_day
$$;
revoke all on function f56_planning.save_batch(uuid,uuid,date,jsonb) from public,anon,authenticated,service_role;
revoke all on function f56_planning.read_receipt(uuid,uuid,date) from public,anon,authenticated,service_role;
revoke all on function f56_planning.read_program(date,uuid) from public,anon,authenticated,service_role;
