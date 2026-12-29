-- AVZ-RUT-02A: lectura preliminar acotada a cierres autorizados del chofer.
-- La identidad de cliente aun no esta acreditada; no agrupa paradas por nombre.
begin;
create policy f2_rut_executor_link_read on public.f2_rut_driver_links for select to f2_eval_executor using (true);
grant select on public.f2_rut_driver_links to f2_eval_executor;
create function public.f2_rut_session_actor_internal() returns uuid
language plpgsql security definer set search_path='' as $$
declare claims jsonb; a uuid; sid uuid;
begin
 begin
  claims:=nullif(current_setting('request.jwt.claims',true),'')::jsonb;
  a:=(claims->>'sub')::uuid; sid:=(claims->>'session_id')::uuid;
  if session_user<>'authenticator' or current_setting('role',true) is distinct from 'authenticated'
   or claims->>'role' is distinct from 'authenticated' or claims->>'aud' is distinct from 'authenticated'
   or claims->'is_anonymous' is distinct from 'false'::jsonb or jsonb_typeof(claims->'exp') is distinct from 'number'
   or (claims->>'exp')::numeric<=extract(epoch from clock_timestamp()) or a is null or sid is null then
   raise exception 'RUT_ROUTE_DENIED' using errcode='42501';
  end if;
 exception when invalid_text_representation or numeric_value_out_of_range then
  raise exception 'RUT_ROUTE_DENIED' using errcode='42501';
 end;
 if not exists(select 1 from auth.sessions s join public.profiles p on p.id=s.user_id
  where s.id=sid and s.user_id=a and (s.not_after is null or s.not_after>clock_timestamp()) and p.is_active) then
  raise exception 'RUT_ROUTE_DENIED' using errcode='42501';
 end if;
 return a;
end $$;
revoke all on function public.f2_rut_session_actor_internal() from public,anon,authenticated,service_role;
grant execute on function public.f2_rut_session_actor_internal() to f2_eval_executor;
create function public.f2_rut_route(p_day date) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a uuid; driver uuid; routes jsonb;
begin
 a:=public.f2_rut_session_actor_internal();
 if p_day is null then raise exception 'RUT_ROUTE_DENIED' using errcode='42501'; end if;
 select l.driver_id into driver from public.f2_rut_driver_links l join public.f2_drivers d on d.id=l.driver_id
  where l.profile_id=a and l.revoked_at is null and d.status='active';
 if driver is null then raise exception 'RUT_ROUTE_DENIED' using errcode='42501'; end if;
 select coalesce(jsonb_agg(jsonb_build_object(
  'routeId',c.value->>'code','closure',c.value,'authorization',x.value,
  'captures',coalesce((select jsonb_agg(k.value order by k.ord) from jsonb_array_elements(coalesce(s.payload->'captures','[]'::jsonb)) with ordinality k(value,ord) where (c.value->'captureIds') ? (k.value->>'id')),'[]'::jsonb),
  'tickets',coalesce((select jsonb_agg(t.value order by t.ord) from jsonb_array_elements(coalesce(s.payload->'issuedTickets','[]'::jsonb)) with ordinality t(value,ord) where t.value->>'trailer'=c.value->>'trailer' and exists(select 1 from jsonb_array_elements_text(t.value->'captureIds') id where (c.value->'captureIds') ? id) and not exists(select 1 from jsonb_array_elements_text(t.value->'captureIds') id where not ((c.value->'captureIds') ? id))),'[]'::jsonb),
  'plans',coalesce((select jsonb_agg(p.value order by p.ord) from jsonb_array_elements(coalesce(s.payload->'plans','[]'::jsonb)) with ordinality p(value,ord) where p.value->>'trailer'=c.value->>'trailer' and exists(select 1 from jsonb_array_elements(c.value->'lines') l where l->>'orderId'=p.value->>'orderId' and l->>'lineId'=p.value->>'lineId')),'[]'::jsonb),
  'customerIdentity','unresolved') order by c.value->>'code'),'[]'::jsonb) into routes
 from f2_eval_private.session_current s
 cross join lateral jsonb_array_elements(coalesce(s.payload->'loadClosures','[]'::jsonb)) c(value)
 cross join lateral jsonb_array_elements(coalesce(s.payload->'exitAuthorizations','[]'::jsonb)) x(value)
 where s.day=p_day and c.value->'association'->>'driverId'=driver::text
  and x.value->>'closureCode'=c.value->>'code' and x.value->>'trailer'=c.value->>'trailer';
 return jsonb_build_object('day',p_day,'ownerId',a,'driverId',driver,'routes',routes,'integrationReady',false);
end $$;
grant create on schema public to f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
alter function public.f2_rut_route(date) owner to f2_eval_executor;
do $$begin execute format('revoke f2_eval_executor from %I',current_user);end$$;
revoke create on schema public from f2_eval_executor;
revoke all on function public.f2_rut_route(date) from public,anon,authenticated,service_role;
grant execute on function public.f2_rut_route(date) to authenticated;
commit;