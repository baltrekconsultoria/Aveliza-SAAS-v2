-- AVZ-INT-05 (cambio local de la integracion, para Codex): disponibilidad para QA sintetico distinta de la operativa.
-- integrationReady sigue en false. Cada ruta declara qaReady solo si toda su carga esta acreditada por consumo
-- sintetico y la jornada de evaluacion que la despacho sigue vigente. Ademas, cuando las pesadas no traen codigo de
-- producto, se usa el product_ref de la fuente sintetica consumida (registro del servidor, nunca una etiqueta).
begin;
grant create on schema public to f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
alter function public.f2_rut_route(date) rename to f2_rut_route_ledger;
revoke all on function public.f2_rut_route_ledger(date) from public,anon,authenticated,service_role;
create function public.f2_rut_route(p_day date) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare base jsonb; r jsonb; s jsonb; p jsonb; stops jsonb; products jsonb; routes jsonb:='[]'::jsonb; refs text[]; ready boolean;
begin
 base:=public.f2_rut_route_ledger(p_day);
 for r in select value from jsonb_array_elements(base->'routes') loop
  ready:=jsonb_array_length(r->'balances')>0
   and not exists(select 1 from jsonb_array_elements(r->'balances') b where b->>'loaded' is null
     or (select coalesce(sum((x->>'quantity')::numeric),0) from jsonb_array_elements(b->'provenance') x where x->>'scope'='SYNTHETIC_QA')<>(b->>'loaded')::numeric)
   and exists(select 1 from f2_eval_private.session_current c join f2_eval_private.actor_scope a on a.actor=c.actor and a.day=c.day
     where c.day=p_day and a.revoked_at is null and a.expires_at>clock_timestamp()
      and exists(select 1 from jsonb_array_elements(coalesce(c.payload->'loadClosures','[]'::jsonb)) l where l->>'code'=r->>'routeId'));
  stops:='[]'::jsonb;
  for s in select value from jsonb_array_elements(r->'stops') loop
   products:='[]'::jsonb;
   for p in select value from jsonb_array_elements(s->'products') loop
    if p->>'productCodeSource'='line-reference' then
     select array_agg(distinct x->>'productRef') into refs from jsonb_array_elements(r->'balances') b cross join lateral jsonb_array_elements(b->'provenance') x
      where exists(select 1 from jsonb_array_elements(p->'captures') c where c->>'id'=b->>'captureId');
     if cardinality(refs)=1 then p:=p||jsonb_build_object('productCode',refs[1],'productCodeSource','synthetic-receipt');end if;
    end if;
    products:=products||p;
   end loop;
   stops:=stops||(s||jsonb_build_object('products',products));
  end loop;
  routes:=routes||(r||jsonb_build_object('stops',stops,'qaReady',ready));
 end loop;
 return base||jsonb_build_object('routes',routes,'integrationReady',false);
end$$;
revoke all on function public.f2_rut_route(date) from public,anon,authenticated,service_role;
grant execute on function public.f2_rut_route(date) to authenticated;
-- La recolocacion admite tambien el producto acreditado por la recepcion sintetica.
do $$
declare def text:=pg_get_functiondef('f2_eval_private.rut_submit_followup(uuid,date,jsonb,jsonb)'::regprocedure); old text:='p->>''productCodeSource''=''capture''';
begin
 if position(old in def)=0 then raise exception 'RUT_QA_PATCH_TARGET_MISSING';end if;
 execute replace(def,old,'p->>''productCodeSource'' in (''capture'',''synthetic-receipt'')');
end$$;
reset role;
do $$begin execute format('revoke f2_eval_executor from %I',current_user);end$$;
revoke create on schema public from f2_eval_executor;
commit;
