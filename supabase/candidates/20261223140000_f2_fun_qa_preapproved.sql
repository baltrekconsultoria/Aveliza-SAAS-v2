-- AVZ-FUN-04D: relaciones QA aprobadas con anticipacion. Se activan dentro de la verificacion existente
-- (f2_eval_record_order_limits), cuando el servidor lee el pedido y acredita limites e identidad de la linea.
-- Registrar o activar una relacion no crea disponibilidad, compromisos ni reservas. Requiere FUN-04 y FUN-04B.
begin;set local lock_timeout='5s';set local statement_timeout='30s';
do $$begin
 if to_regclass('f2_eval_private.des_qa_receipt_scopes') is null or to_regprocedure('public.f2_eval_prepare_qa_excess(date,text,text,text)') is null
  or to_regprocedure('public.f2_eval_record_order_limits(uuid,date,jsonb,jsonb)') is null then raise exception 'FUN04D_PREREQUISITE';end if;
end$$;
grant create on schema public to f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;

-- Solo la configura la administracion de QA. Los roles de la API no la leen ni la escriben.
create table if not exists f2_eval_private.des_qa_relation_approvals(
 owner uuid not null, day date not null, site_id uuid not null,
 order_id text not null check(btrim(order_id)<>''), line_id text not null check(btrim(line_id)<>''),
 receipt_key text not null check(btrim(receipt_key)<>''), product_ref text not null check(btrim(product_ref)<>''),
 category text not null check(btrim(category)<>''), origin_row_id text not null default '',
 line_unit text not null check(btrim(line_unit)<>''), line_product text not null check(btrim(line_product)<>''),
 line_bird text not null, line_supplier text not null,
 approval_ref text not null check(btrim(approval_ref)<>''), approved_at timestamptz not null default now(), expires_at timestamptz not null,
 state text not null default 'pending' check(state in ('pending','active','blocked','revoked')), reason text, checked_at timestamptz,
 primary key(owner,day,order_id,line_id,receipt_key,origin_row_id)
);
alter table f2_eval_private.des_qa_relation_approvals enable row level security;
revoke all on f2_eval_private.des_qa_relation_approvals from public,anon,authenticated,service_role;
alter table f2_eval_private.des_qa_receipt_scopes add column if not exists expires_at timestamptz not null default 'infinity';

create or replace function f2_eval_private.qa_norm(v text) returns text language sql immutable set search_path='' as $$
 select lower(regexp_replace(btrim(coalesce(v,'')),'\s+',' ','g'))
$$;

-- p_lines es lo que el servidor leyo del pedido; el navegador no aporta nada. Nunca interrumpe el registro de limites.
create or replace function f2_eval_private.activate_qa_relations(p_actor uuid,p_day date,p_orders jsonb,p_lines jsonb) returns void
language plpgsql set search_path='' as $$
declare a f2_eval_private.des_qa_relation_approvals%rowtype;l jsonb;found_lines integer;why text;bucket uuid;
begin
 for a in select r.* from f2_eval_private.des_qa_relation_approvals r
   where r.day=p_day and r.state<>'revoked' and p_orders ? r.order_id
    and r.owner in (select m.owner from f2_eval_private.day_members m where m.actor=p_actor and m.day=p_day and m.revoked_at is null and m.expires_at>clock_timestamp())
   order by r.owner,r.order_id,r.line_id,r.receipt_key,r.origin_row_id for update
 loop
  begin
   why:=null;bucket:=null;
   select count(*),min(x::text)::jsonb into found_lines,l from jsonb_array_elements(p_lines) x where x->>'orderId'=a.order_id and x->>'lineId'=a.line_id;
   if a.expires_at<=clock_timestamp() then why:='APPROVAL_EXPIRED';
   elsif f2_eval_private.capture_site_current(a.owner) is distinct from a.site_id then why:='SITE_CHANGED';
   elsif found_lines<>1 then why:='LINE_NOT_FOUND';
   elsif f2_eval_private.qa_norm(l->>'unit')<>f2_eval_private.qa_norm(a.line_unit) then why:='LINE_UNIT_CHANGED';
   elsif f2_eval_private.qa_norm(l->>'product')<>f2_eval_private.qa_norm(a.line_product) or f2_eval_private.qa_norm(l->>'birdType')<>f2_eval_private.qa_norm(a.line_bird) then why:='LINE_PRODUCT_CHANGED';
   elsif f2_eval_private.qa_norm(l->>'supplier')<>f2_eval_private.qa_norm(a.line_supplier) then why:='LINE_SUPPLIER_CHANGED';
   elsif not exists(select 1 from f2_eval_private.order_limits t where t.actor=p_actor and t.day=p_day and t.order_id=a.order_id and t.line_id=a.line_id and t.crate_limit>0 and t.expires_at>clock_timestamp()) then why:='LINE_WITHOUT_ACCREDITED_CRATES';
   else
    select b.id into bucket from t2.inventory_receipts z join t2.inventory_buckets b on b.id=z.bucket_id
      join t2.inventory_arrivals ar on ar.arrival_ref=z.arrival_ref and ar.bucket_id=b.id and ar.lot_ref=b.lot_ref
     where z.business_key=a.receipt_key and b.scope_id='SYNTHETIC_QA' and b.unit='JABAS' and b.product_ref=a.product_ref;
    if bucket is null then why:='RECEIPT_INVALID';
    else
     insert into f2_eval_private.des_qa_receipt_scopes as s(owner,day,site_id,order_id,line_id,bucket_id,receipt_key,product_ref,category,origin_row_id,expires_at)
      values(a.owner,a.day,a.site_id,a.order_id,a.line_id,bucket,a.receipt_key,a.product_ref,a.category,a.origin_row_id,a.expires_at)
      on conflict(owner,day,site_id,order_id,line_id,bucket_id,receipt_key,origin_row_id) do update set active=true,expires_at=excluded.expires_at
      where s.product_ref=excluded.product_ref and s.category=excluded.category;
     if not found then why:='SCOPE_CONFLICT';end if;
    end if;
   end if;
  exception when others then why:='ACTIVATION_ERROR';
  end;
  if why is not null then
   update f2_eval_private.des_qa_receipt_scopes s set active=false where s.owner=a.owner and s.day=a.day and s.order_id=a.order_id and s.line_id=a.line_id
    and s.receipt_key=a.receipt_key and s.origin_row_id=a.origin_row_id and s.product_ref=a.product_ref and s.category=a.category;
  end if;
  update f2_eval_private.des_qa_relation_approvals r set state=case when why is null then 'active' else 'blocked' end,reason=why,checked_at=clock_timestamp()
   where r.owner=a.owner and r.day=a.day and r.order_id=a.order_id and r.line_id=a.line_id and r.receipt_key=a.receipt_key and r.origin_row_id=a.origin_row_id;
 end loop;
end$$;
revoke all on function f2_eval_private.qa_norm(text),f2_eval_private.activate_qa_relations(uuid,date,jsonb,jsonb) from public,anon,authenticated,service_role;

-- Lectura para la pantalla: estado y motivo por linea de la jornada del titular. No devuelve datos comerciales.
create or replace function public.f2_eval_qa_relations(p_day date) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare own uuid;me uuid;site uuid;
begin
 if p_day is null then raise exception 'FUN04D_INVALID' using errcode='22023';end if;
 own:=f2_eval_private.require_scope(p_day);me:=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid;
 site:=f2_eval_private.capture_site_current(me);
 if site is null or f2_eval_private.capture_site_current(own) is distinct from site then raise exception 'FUN04D_DENIED' using errcode='42501';end if;
 return jsonb_build_object('day',p_day,'relations',(select coalesce(jsonb_agg(jsonb_build_object('orderId',r.order_id,'lineId',r.line_id,'originRowId',r.origin_row_id,
   'state',case when r.state<>'revoked' and r.expires_at<=clock_timestamp() then 'blocked' else r.state end,
   'reason',case when r.state<>'revoked' and r.expires_at<=clock_timestamp() then 'APPROVAL_EXPIRED' else r.reason end) order by r.order_id,r.line_id,r.receipt_key),'[]'::jsonb)
  from f2_eval_private.des_qa_relation_approvals r where r.owner=own and r.day=p_day and r.site_id=site));
end$$;
revoke all on function public.f2_eval_qa_relations(date) from public,anon,authenticated,service_role;
grant execute on function public.f2_eval_qa_relations(date) to authenticated;

-- Activacion dentro de la verificacion existente y vigencia de la relacion al acreditar.
do $$
declare src text;hook constant text:='perform f2_eval_private.activate_qa_relations(p_actor,p_day,p_orders,p_lines);';fn text;
begin
 src:=pg_get_functiondef('public.f2_eval_record_order_limits(uuid,date,jsonb,jsonb)'::regprocedure);
 if position(hook in src)=0 then
  if (select count(*) from regexp_matches(src,'end loop;\s*return n;','g'))<>1 then raise exception 'FUN04D_ANCHOR_LIMITS';end if;
  execute regexp_replace(src,'end loop;(\s*)return n;','end loop;\1'||hook||'\1return n;');
 end if;
 foreach fn in array array['public.f2_eval_accredit_qa_capture(date,text,text)','public.f2_eval_prepare_qa_excess(date,text,text,text)'] loop
  src:=pg_get_functiondef(fn::regprocedure);
  if position('a.expires_at>clock_timestamp()' in src)=0 then
   if (select count(*) from regexp_matches(src,'and a\.active\M','g'))<>2 then raise exception 'FUN04D_ANCHOR_SCOPE';end if;
   execute regexp_replace(src,'and a\.active\M','and a.active and a.expires_at>clock_timestamp()','g');
  end if;
 end loop;
end$$;

reset role;
do $$begin execute format('revoke f2_eval_executor from %I',current_user);end$$;
revoke create on schema public from f2_eval_executor;
notify pgrst,'reload schema';
commit;
