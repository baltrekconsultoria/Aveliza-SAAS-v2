create function public.route_complete_operation_request(
  p_request_id uuid,
  p_actor_profile_id uuid,
  p_operation text,
  p_payload_hash text,
  p_result_payload jsonb,
  p_route_id uuid default null
)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_request public.route_operation_requests%rowtype;
  v_result_route_id uuid;
begin
  select *
    into v_request
    from public.route_operation_requests
   where request_id = p_request_id
   for update;

  if not found then
    raise exception using
      errcode = 'P0001',
      message = 'route.internal_request_missing';
  end if;

  if v_request.actor_profile_id is distinct from p_actor_profile_id then
    raise exception using
      errcode = 'P0001',
      message = 'route.request_id_reused';
  end if;

  if v_request.operation is distinct from p_operation then
    raise exception using
      errcode = 'P0001',
      message = 'route.request_id_reused';
  end if;

  if v_request.payload_hash is distinct from p_payload_hash then
    raise exception using
      errcode = 'P0001',
      message = 'route.request_id_reused';
  end if;

  if v_request.route_id is not null
     and p_route_id is not null
     and v_request.route_id is distinct from p_route_id then
    raise exception using
      errcode = 'P0001',
      message = 'route.internal_request_route_mismatch';
  end if;

  if v_request.status = 'completed' then
    return v_request.result_payload;
  end if;

  if p_result_payload is null then
    raise exception using
      errcode = 'P0001',
      message = 'route.internal_request_result';
  end if;

  v_result_route_id := coalesce(v_request.route_id, p_route_id);

  update public.route_operation_requests
     set status = 'completed',
         result_payload = p_result_payload,
         completed_at = clock_timestamp(),
         updated_at = clock_timestamp(),
         route_id = v_result_route_id
   where request_id = p_request_id;

  return p_result_payload;
end;
$$;

create function public.route_release_operation_request(
  p_request_id uuid,
  p_actor_profile_id uuid,
  p_operation text,
  p_payload_hash text
)
returns void
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_request public.route_operation_requests%rowtype;
begin
  select *
    into v_request
    from public.route_operation_requests
   where request_id = p_request_id
   for update;

  if not found then
    raise exception using
      errcode = 'P0001',
      message = 'route.internal_request_missing';
  end if;

  if v_request.actor_profile_id is distinct from p_actor_profile_id then
    raise exception using
      errcode = 'P0001',
      message = 'route.request_id_reused';
  end if;

  if v_request.operation is distinct from p_operation then
    raise exception using
      errcode = 'P0001',
      message = 'route.request_id_reused';
  end if;

  if v_request.payload_hash is distinct from p_payload_hash then
    raise exception using
      errcode = 'P0001',
      message = 'route.request_id_reused';
  end if;

  if v_request.status = 'completed' then
    raise exception using
      errcode = 'P0001',
      message = 'route.internal_request_completed';
  end if;

  delete from public.route_operation_requests
   where request_id = p_request_id;
end;
$$;

alter function public.route_complete_operation_request(uuid, uuid, text, text, jsonb, uuid)
  owner to postgres;
alter function public.route_release_operation_request(uuid, uuid, text, text)
  owner to postgres;

comment on function public.route_complete_operation_request(uuid, uuid, text, text, jsonb, uuid) is
  'Private pending-to-completed primitive. A completed request returns its persisted result without rewriting it.';

comment on function public.route_release_operation_request(uuid, uuid, text, text) is
  'Private pending reservation release for future requires_confirmation responses; a confirmed retry must use a new request_id.';

revoke execute on function public.route_complete_operation_request(uuid, uuid, text, text, jsonb, uuid)
  from public, anon, authenticated, service_role;
revoke execute on function public.route_release_operation_request(uuid, uuid, text, text)
  from public, anon, authenticated, service_role;
