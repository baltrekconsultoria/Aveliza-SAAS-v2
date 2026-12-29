-- FUN-06: habilita disponibilidad acreditada para pedidos adicionales de UNA jornada y sede de evaluación.
-- Simulación por defecto: solo muestra lo que haría. Aplicar con  -v apply=true.
-- Uso: psql -v day=AAAA-MM-DD -v site=<uuid> -v product=<producto> -v receipt=<clave de recepción> -v category=<categoría> [-v apply=true] -f este_archivo
-- No crea existencias: usa una recepción sintética ya registrada y con saldo. No toca relaciones de pedidos comerciales.
\set ON_ERROR_STOP on
\if :{?apply}
\else
\set apply false
\endif
begin;set local lock_timeout='5s';set local statement_timeout='30s';
select set_config('fun06.args',json_build_object('day',:'day','site',:'site','product',:'product','receipt',:'receipt','category',:'category')::text,true);
do $$
declare a json:=current_setting('fun06.args')::json;r record;
begin
 if (a->>'day')::date<(clock_timestamp() at time zone 'America/Lima')::date then raise exception 'FUN06_DAY_PAST';end if;
 if (a->>'day')::date=date '2026-12-03' then raise exception 'FUN06_DAY_RESERVED';end if;
 if not exists(select 1 from public.sites s where s.id=(a->>'site')::uuid) then raise exception 'FUN06_SITE_UNKNOWN';end if;
 select b.id bucket,b.product_ref,b.physical_qty-b.reserved_qty free into r from t2.inventory_receipts x
  join t2.inventory_buckets b on b.id=x.bucket_id and b.scope_id='SYNTHETIC_QA' and b.unit='JABAS'
  join t2.inventory_arrivals ar on ar.arrival_ref=x.arrival_ref and ar.bucket_id=b.id and ar.lot_ref=b.lot_ref
  where x.business_key=a->>'receipt';
 if not found then raise exception 'FUN06_RECEIPT_UNKNOWN';end if;
 if r.free<=0 then raise exception 'FUN06_RECEIPT_WITHOUT_BALANCE';end if;
 raise notice 'Recepción % · saldo libre % jaba(s) · producto % para % en la sede %',a->>'receipt',r.free,a->>'product',a->>'day',a->>'site';
 insert into f2_eval_private.fun06_availability(day,site_id,product,bucket_id,receipt_key,product_ref,category)
  values((a->>'day')::date,(a->>'site')::uuid,a->>'product',r.bucket,a->>'receipt',r.product_ref,a->>'category')
  on conflict(day,site_id,product,receipt_key) do update set active=true,category=excluded.category;
end$$;
\if :apply
commit;
\echo 'Disponibilidad registrada.'
\else
rollback;
\echo 'Simulación: no se guardó nada. Repita con -v apply=true.'
\endif
