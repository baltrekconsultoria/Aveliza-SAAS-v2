-- AVZ-RUT-02A: staging privado e idempotente de fotografias para protocolo 2.
-- Ninguna fotografia se elimina automaticamente; no confirma una operacion de reparto.
begin;
grant create on schema public to f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
create table f2_eval_private.rut_photos(
 actor uuid not null, operation_id uuid not null, photo_id text not null,
 day date not null, route_id text not null, metadata jsonb not null, bytes bytea not null,
 received_at timestamptz not null default clock_timestamp(),
 primary key(actor,operation_id,photo_id)
);
alter table f2_eval_private.rut_photos enable row level security;
revoke all on f2_eval_private.rut_photos from public,anon,authenticated,service_role;
create function public.f2_rut_photo(p_day date,p_route text,p_operation uuid,p_photo jsonb,p_base64 text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a uuid; r jsonb; b bytea; prior f2_eval_private.rut_photos%rowtype; v_photo_id text; taken timestamptz;
begin
 a:=public.f2_rut_session_actor_internal();
 if p_day is null or coalesce(p_route,'')='' or p_operation is null or p_operation::text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
  or jsonb_typeof(p_photo) is distinct from 'object' or coalesce(p_photo->>'id','')='' or coalesce(p_photo->>'mime','') not like 'image/%'
  or jsonb_typeof(p_photo->'size') is distinct from 'number' or coalesce(p_photo->>'takenAt','')='' or p_base64 is null
  or (p_photo-ARRAY['id','mime','size','takenAt'])<>'{}'::jsonb then raise exception 'RUT_PHOTO_INVALID' using errcode='22023';end if;
 begin b:=decode(p_base64,'base64');taken:=(p_photo->>'takenAt')::timestamptz;
 exception when others then raise exception 'RUT_PHOTO_INVALID' using errcode='22023';end;
 if (p_photo->>'size')::numeric<>octet_length(b) or octet_length(b)=0 then raise exception 'RUT_PHOTO_INVALID' using errcode='22023';end if;
 -- Same basic format signatures as the existing PERSIST-06 evidence verifier.
 -- Unknown image formats remain temporary; no new size or retention policy is imposed.
 case p_photo->>'mime'
  when 'image/jpeg' then if substring(b from 1 for 3)<>decode('ffd8ff','hex') then raise exception 'RUT_PHOTO_INVALID' using errcode='22023';end if;
  when 'image/png' then if substring(b from 1 for 8)<>decode('89504e470d0a1a0a','hex') then raise exception 'RUT_PHOTO_INVALID' using errcode='22023';end if;
  when 'image/webp' then if substring(b from 1 for 4)<>decode('52494646','hex') or substring(b from 9 for 4)<>decode('57454250','hex') then raise exception 'RUT_PHOTO_INVALID' using errcode='22023';end if;
  else raise exception 'RUT_PHOTO_FORMAT_PENDING' using errcode='PT503';
 end case;
 r:=public.f2_rut_route(p_day);
 if not exists(select 1 from jsonb_array_elements(r->'routes') x where x->>'routeId'=p_route) then raise exception 'RUT_ROUTE_DENIED' using errcode='42501';end if;
 v_photo_id:=p_photo->>'id';
 perform pg_advisory_xact_lock(hashtextextended('f2:rut:operation:'||a::text||':'||p_operation::text,0));
 select * into prior from f2_eval_private.rut_photos where actor=a and operation_id=p_operation and f2_eval_private.rut_photos.photo_id=v_photo_id;
 if found then
  if prior.day<>p_day or prior.route_id<>p_route or prior.metadata<>p_photo or prior.bytes<>b then raise exception 'RUT_PHOTO_CONFLICT' using errcode='23505';end if;
  return jsonb_build_object('id',v_photo_id,'status','duplicate');
 end if;
 insert into f2_eval_private.rut_photos(actor,operation_id,photo_id,day,route_id,metadata,bytes) values(a,p_operation,v_photo_id,p_day,p_route,p_photo,b);
 return jsonb_build_object('id',v_photo_id,'status','stored');
end$$;
revoke all on function public.f2_rut_photo(date,text,uuid,jsonb,text) from public,anon,authenticated,service_role;
grant execute on function public.f2_rut_photo(date,text,uuid,jsonb,text) to authenticated;
reset role;
do $$begin execute format('revoke f2_eval_executor from %I',current_user);end$$;
revoke create on schema public from f2_eval_executor;
commit;