-- Inventario operativo sobre las estructuras t2.inventory_* existentes. Se instala APAGADO: sin activar el
-- interruptor no registra ningun movimiento. No escribe en T1 ni SharePoint. Requiere 20261216260000.
begin;
create table t2.f2_inventory_control(singleton boolean primary key default true check(singleton), enabled boolean not null default false,
 cut_minutes integer not null default 0 check(cut_minutes between 0 and 1439));
insert into t2.f2_inventory_control default values;
alter table t2.f2_inventory_control enable row level security;
revoke all on t2.f2_inventory_control from public,anon,authenticated;

-- Almacen movil (camion), conteo fisico y marca de saldo acreditado.
do $$
declare c record;
begin
 for c in select conrelid::regclass t,conname from pg_constraint where contype='c' and
   (conrelid='t2.inventory_buckets'::regclass and pg_get_constraintdef(oid) like '%TEMPORAL%'
    or conrelid in ('t2.inventory_audit_events'::regclass,'t2.inventory_operation_receipts'::regclass) and pg_get_constraintdef(oid) like '%RETURN_ACCEPT%') loop
  execute format('alter table %s drop constraint %I',c.t,c.conname);
 end loop;
end$$;
alter table t2.inventory_buckets add constraint inventory_buckets_zone_check check (zone in ('TEMPORAL','STOCK','MOVIL'));
alter table t2.inventory_audit_events add constraint inventory_audit_events_event_type_check
 check (event_type in ('ARRIVAL','RECEIVE','MOVE','RESERVE','UNDO','AUTHORIZE','DEPART','RETURN_REQUEST','RETURN_ACCEPT','COUNT'));
alter table t2.inventory_operation_receipts add constraint inventory_operation_receipts_operation_type_check
 check (operation_type in ('ARRIVAL','RECEIVE','MOVE','RESERVE','UNDO','AUTHORIZE','DEPART','RETURN_REQUEST','RETURN_ACCEPT','COUNT'));
alter table t2.inventory_buckets add column counted_at timestamptz;
create unique index f2_inventory_bucket_key on t2.inventory_buckets(scope_id,location_id,zone,lot_ref,product_ref,unit)
 where scope_id='f2' and variant_ref is null and size_ref is null and sex is null and condition_ref is null;

-- Una operacion = un recibo y un evento. Lineas: {location,zone,lot,supplier,product,kg,birds,crates,toLocation,toZone}.
create function public.f2_inventory_post(p_request uuid,p_operation text,p_lines jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); duty text; hash text; prior t2.inventory_operation_receipts%rowtype; x jsonb; u record; qty bigint; ref text; result jsonb; n integer:=0; history jsonb:='[]'::jsonb;
begin
 -- Apagado es apagado para cualquiera: se rechaza antes de mirar identidad o datos.
 if not (select enabled from t2.f2_inventory_control) then raise exception 'INVENTORY_DISABLED' using errcode='55000'; end if;
 if actor is null or persist07_sales_api.can_read_verified_orders() is distinct from true then raise exception 'INVENTORY_DENIED' using errcode='42501'; end if;
 select d.duty_code into duty from t2.operational_duties d where d.profile_id=actor and d.duty_code in ('T2_PESADOR','T2_SUPERVISOR','T2_SUPERIOR')
   and d.revoked_at is null and (d.valid_until is null or d.valid_until>statement_timestamp())
   order by case d.duty_code when 'T2_SUPERIOR' then 1 when 'T2_SUPERVISOR' then 2 else 3 end limit 1;
 if duty is null or (p_operation='COUNT' and duty='T2_PESADOR') then raise exception 'INVENTORY_DENIED' using errcode='42501'; end if;
 if p_request is null or p_operation not in ('RECEIVE','MOVE','COUNT') or jsonb_typeof(p_lines) is distinct from 'array'
    or jsonb_array_length(p_lines) not between 1 and 200 then raise exception 'INVENTORY_INVALID' using errcode='22023'; end if;
 hash:=encode(sha256(convert_to(p_operation||p_lines::text,'UTF8')),'hex');
 perform pg_advisory_xact_lock(hashtext('f2_inventory'));
 select * into prior from t2.inventory_operation_receipts where request_key=p_request;
 if found then
  if prior.actor_profile_id<>actor or prior.payload_sha256<>hash then raise exception 'INVENTORY_REQUEST_REUSED' using errcode='23505'; end if;
  return prior.result_json;
 end if;
 for x in select value from jsonb_array_elements(p_lines) loop
  if coalesce(x->>'location','')='' or coalesce(x->>'zone','') not in ('TEMPORAL','STOCK','MOVIL') or coalesce(x->>'lot','')=''
     or coalesce(x->>'supplier','')='' or coalesce(x->>'product','')=''
     or (p_operation='MOVE' and (coalesce(x->>'toLocation','')='' or coalesce(x->>'toZone','') not in ('TEMPORAL','STOCK','MOVIL')
         or (x->>'toLocation'=x->>'location' and x->>'toZone'=x->>'zone')))
     or exists(select 1 from unnest(array['kg','birds','crates']) k where jsonb_typeof(x->k) is distinct from 'number' or (x->>k)::numeric<0 or (x->>k)::numeric>10000000)
     or (x->>'birds')::numeric<>trunc((x->>'birds')::numeric) or (x->>'crates')::numeric<>trunc((x->>'crates')::numeric) then
   raise exception 'INVENTORY_INVALID' using errcode='22023'; end if;
  if p_operation<>'COUNT' and (x->>'kg')::numeric+(x->>'birds')::numeric+(x->>'crates')::numeric=0 then raise exception 'INVENTORY_INVALID' using errcode='22023'; end if;
  ref:=(x->>'supplier')||' | '||(x->>'product');
  for u in select * from (values ('KG_MILLI',round((x->>'kg')::numeric*1000)),('UND',(x->>'birds')::numeric),('JABAS',(x->>'crates')::numeric)) v(unit,q) loop
   qty:=u.q;
   insert into t2.inventory_buckets(scope_id,location_id,zone,lot_ref,product_ref,unit)
    values('f2',x->>'location',x->>'zone',x->>'lot',ref,u.unit) on conflict do nothing;
   if p_operation='COUNT' then
    -- El reconteo deja el saldo anterior de cada unidad en el recibo.
    history:=history||(select jsonb_build_object('location',b.location_id,'zone',b.zone,'lot',b.lot_ref,'product',b.product_ref,'unit',b.unit,'before',b.physical_qty,'after',qty,'previousCountAt',b.counted_at)
      from t2.inventory_buckets b where b.scope_id='f2' and b.location_id=x->>'location' and b.zone=x->>'zone' and b.lot_ref=x->>'lot' and b.product_ref=ref and b.unit=u.unit);
    update t2.inventory_buckets set physical_qty=qty,counted_at=statement_timestamp(),version=version+1
     where scope_id='f2' and location_id=x->>'location' and zone=x->>'zone' and lot_ref=x->>'lot' and product_ref=ref and unit=u.unit;
   elsif p_operation='RECEIVE' then
    update t2.inventory_buckets set physical_qty=physical_qty+qty,version=version+1
     where scope_id='f2' and location_id=x->>'location' and zone=x->>'zone' and lot_ref=x->>'lot' and product_ref=ref and unit=u.unit;
   else
    update t2.inventory_buckets set physical_qty=physical_qty-qty,version=version+1
     where scope_id='f2' and location_id=x->>'location' and zone=x->>'zone' and lot_ref=x->>'lot' and product_ref=ref and unit=u.unit and physical_qty-reserved_qty>=qty;
    if not found then raise exception 'INVENTORY_INSUFFICIENT' using errcode='23514'; end if;
    insert into t2.inventory_buckets(scope_id,location_id,zone,lot_ref,product_ref,unit)
     values('f2',x->>'toLocation',x->>'toZone',x->>'lot',ref,u.unit) on conflict do nothing;
    update t2.inventory_buckets set physical_qty=physical_qty+qty,version=version+1
     where scope_id='f2' and location_id=x->>'toLocation' and zone=x->>'toZone' and lot_ref=x->>'lot' and product_ref=ref and unit=u.unit;
   end if;
  end loop;
  n:=n+1;
 end loop;
 result:=jsonb_build_object('request',p_request,'operation',p_operation,'lines',n,'detail',p_lines,'counted',history);
 insert into t2.inventory_operation_receipts(request_key,operation_type,payload_sha256,actor_profile_id,result_json)
  values(p_request,p_operation,hash,actor,result);
 insert into t2.inventory_audit_events(request_key,event_type,actor_profile_id,business_ref)
  values(p_request,p_operation,actor,'f2:'||p_request);
 return result;
end$$;

-- Saldo por ubicacion, lote y producto. Sin conteo, el stock inicial es desconocido (anchored=false), no cero.
create function public.f2_inventory_balance() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or persist07_sales_api.can_read_verified_orders() is distinct from true
    or not exists(select 1 from t2.operational_duties d where d.profile_id=auth.uid() and d.duty_code in ('T2_SUPERVISOR','T2_SUPERIOR')
      and d.revoked_at is null and (d.valid_until is null or d.valid_until>statement_timestamp())) then
  raise exception 'INVENTORY_DENIED' using errcode='42501'; end if;
 return (select jsonb_build_object('cutMinutes',(select cut_minutes from t2.f2_inventory_control),'lines',coalesce(jsonb_agg(row_to_json(l) order by l.location,l.product,l.lot),'[]'::jsonb))
  from (select location_id location,zone,lot_ref lot,product_ref product,
     coalesce(sum(physical_qty) filter(where unit='KG_MILLI'),0)/1000.0 kg,
     coalesce(sum(physical_qty) filter(where unit='UND'),0) birds,
     coalesce(sum(physical_qty) filter(where unit='JABAS'),0) crates,
     bool_and(counted_at is not null) anchored
   from t2.inventory_buckets where scope_id='f2' group by location_id,zone,lot_ref,product_ref) l);
end$$;
revoke all on function public.f2_inventory_post(uuid,text,jsonb),public.f2_inventory_balance() from public,anon;
grant execute on function public.f2_inventory_post(uuid,text,jsonb),public.f2_inventory_balance() to authenticated;
notify pgrst, 'reload schema';
commit;
