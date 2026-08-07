create function public.route_reserve_operation_request(
  p_request_id uuid,
  p_actor_profile_id uuid,
  p_operation text,
  p_purchase_order_id uuid,
  p_route_id uuid,
  p_payload_hash text
)
returns table(
  reservation_state text,
  result_payload jsonb
)
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_existing public.route_operation_requests%rowtype;
  v_reserved_request_id uuid;
  v_attempt integer;
begin
  for v_attempt in 1..2 loop
    insert into public.route_operation_requests(
      request_id,
      actor_profile_id,
      operation,
      purchase_order_id,
      route_id,
      payload_hash,
      status
    )
    values(
      p_request_id,
      p_actor_profile_id,
      p_operation,
      p_purchase_order_id,
      p_route_id,
      p_payload_hash,
      'pending'
    )
    on conflict(request_id) do nothing
    returning request_id into v_reserved_request_id;

    if found then
      return query select 'reserved'::text, null::jsonb;
      return;
    end if;

    select *
      into v_existing
      from public.route_operation_requests
     where request_id = p_request_id
     for update;

    if found then
      if v_existing.actor_profile_id is distinct from p_actor_profile_id then
        raise exception using
          errcode = 'P0001',
          message = 'route.request_id_reused';
      end if;

      if v_existing.operation is distinct from p_operation then
        raise exception using
          errcode = 'P0001',
          message = 'route.request_id_reused';
      end if;

      if v_existing.payload_hash is distinct from p_payload_hash then
        raise exception using
          errcode = 'P0001',
          message = 'route.request_id_reused';
      end if;

      if v_existing.status = 'completed' then
        return query select 'replay'::text, v_existing.result_payload;
        return;
      end if;

      return query select 'pending'::text, null::jsonb;
      return;
    end if;
  end loop;

  raise exception using
    errcode = 'P0001',
    message = 'route.internal_request_reservation';
end;
$$;

alter function public.route_reserve_operation_request(uuid, uuid, text, uuid, uuid, text)
  owner to postgres;

comment on function public.route_reserve_operation_request(uuid, uuid, text, uuid, uuid, text) is
  'Private request_id reservation/replay primitive. It reserves pending rows, replays exact completed results, and retries a vanished concurrent reservation at most once.';

revoke execute on function public.route_reserve_operation_request(uuid, uuid, text, uuid, uuid, text)
  from public, anon, authenticated, service_role;
