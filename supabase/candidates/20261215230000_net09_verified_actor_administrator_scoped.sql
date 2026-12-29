-- CANDIDATO NO APLICADO NI PROBADO EN BASE. Cambio de control de acceso: requiere autorizacion expresa.
-- Permite la lectura NET09 a un perfil 'administrator' activo SOLO si tiene al menos una concesion individual vigente.
-- No cambia roles, grants de funciones ni las comprobaciones por ruta/concesion de list_routes, route_detail y route_supply.
-- list_purchase_items conserva su propio limite (identidad, fecha y vencimiento fijos) y no cambia.
-- Reversion: restaurar la condicion p.role::text='net09_viewer' (definicion previa).
begin;
create or replace function net09_t1_private.verified_actor()
 returns uuid language plpgsql stable security definer set search_path to ''
as $function$
declare a uuid; sid uuid; c jsonb;
begin
 if session_user<>'authenticator' or current_setting('role',true) is distinct from 'authenticated' then return null;end if;
 begin
  c:=auth.jwt(); a:=auth.uid();sid:=(c->>'session_id')::uuid;
  if a is null or sid is null or c->'is_anonymous' is distinct from 'false'::jsonb or c->>'role' is distinct from 'authenticated' or c->>'aud' is distinct from 'authenticated' or c->>'sub' is distinct from a::text or jsonb_typeof(c->'exp') is distinct from 'number' or (c->>'exp')::numeric<=extract(epoch from statement_timestamp()) then return null;end if;
 exception when invalid_text_representation or numeric_value_out_of_range then return null;end;
 if not exists(select 1 from auth.sessions ss join public.profiles p on p.id=ss.user_id where ss.id=sid and ss.user_id=a and (ss.not_after is null or ss.not_after>statement_timestamp()) and p.is_active
   and (p.role::text='net09_viewer' or (p.role::text='administrator' and exists(
     select 1 from net09_t1_private.route_grants g where g.profile_id=p.id and g.revoked_at is null and g.expires_at>statement_timestamp())))) then return null;end if;
 return a;
end $function$;
commit;
