-- AVZ-CIERRE-01. Lectura operativa de T1 por sede, jornada y función, sobre las concesiones individuales existentes.
-- Causa: las concesiones de ruta se cargaban a mano con vencimiento y todas vencieron el 23/12 a las 23:59.
-- Quien tiene función T2 vigente y la jornada autorizada obtiene lectura de las rutas de esa fecha cuyo destino es su sede,
-- hasta el mismo vencimiento de esa autorización. No toca T1, no acredita recepción ni stock y no revive concesiones revocadas.
-- Reversión: drop function public.f2_eval_sync_t1_reads(date); drop function net09_t1_private.grant_site_day_reads(uuid,date);
--   y, para retirar lo concedido: update net09_t1_private.route_grants set revoked_at=now() where revoked_at is null and expires_at>now();
--   (al instalar no había ninguna concesión vigente).
begin;

create function net09_t1_private.grant_site_day_reads(p_actor uuid,p_day date) returns integer
language plpgsql volatile security definer set search_path='' as $$
declare site uuid;until timestamptz;changed integer;
begin
 if not exists(select 1 from public.profiles p where p.id=p_actor and p.is_active and p.role::text in ('net09_viewer','administrator'))
    or not exists(select 1 from public.f2_t2_duty_holders() h where h.actor=p_actor) then return 0;end if;
 site:=f2_eval_private.capture_site_current(p_actor);
 select a.expires_at into until from f2_eval_private.actor_scope a
  where a.actor=p_actor and a.day=p_day and a.revoked_at is null and a.expires_at>clock_timestamp();
 if site is null or until is null then return 0;end if;
 insert into net09_t1_private.route_grants as g(profile_id,route_id,purchase_order_id,expires_at)
  select p_actor,r.id,r.purchase_order_id,until from public.routes r
   join public.site_destinations d on d.destination_id=r.destination_id and d.site_id=site
   where r.route_date=p_day and r.purchase_order_id is not null
 on conflict(profile_id,route_id) do update set purchase_order_id=excluded.purchase_order_id,expires_at=excluded.expires_at
  where g.revoked_at is null and g.expires_at is not null
    and (g.expires_at<excluded.expires_at or g.purchase_order_id<>excluded.purchase_order_id);
 get diagnostics changed=row_count;
 return changed;
end$$;
revoke all on function net09_t1_private.grant_site_day_reads(uuid,date) from public;

-- Solo la propia persona, con su sesión vigente. Sin jornada autorizada no concede nada y la pantalla sigue con lo que ya tenga.
create function public.f2_eval_sync_t1_reads(p_day date) returns integer
language plpgsql volatile security definer set search_path='' as $$
declare me uuid;sid uuid;
begin
 me:=auth.uid();
 begin sid:=(auth.jwt()->>'session_id')::uuid;exception when invalid_text_representation then sid:=null;end;
 if p_day is null or me is null or sid is null or current_setting('role',true) is distinct from 'authenticated'
    or not exists(select 1 from auth.sessions s where s.id=sid and s.user_id=me and (s.not_after is null or s.not_after>statement_timestamp()))
 then raise exception 'T1_READ_DENIED' using errcode='42501';end if;
 return net09_t1_private.grant_site_day_reads(me,p_day);
end$$;
revoke all on function public.f2_eval_sync_t1_reads(date) from public,anon,service_role;
grant execute on function public.f2_eval_sync_t1_reads(date) to authenticated;

-- Jornadas ya autorizadas y vigentes al instalar.
select net09_t1_private.grant_site_day_reads(a.actor,a.day)
  from f2_eval_private.actor_scope a where a.revoked_at is null and a.expires_at>clock_timestamp();

notify pgrst,'reload schema';
commit;
