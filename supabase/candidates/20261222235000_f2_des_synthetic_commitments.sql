-- AVZ-INT-04: minimum extension to accredit commitments per synthetic source. Synthetic evaluation only.
-- A commitment is what one order line holds against one bucket. Demand-level data names a product, not a source,
-- so nothing is inferred from product, supplier or category: without a row here there is no commitment.
-- Outstanding = committed minus what that same line already reserved or consumed from that bucket, so a physical
-- reservation is never discounted twice. Invariant at commit: physical - reserved >= outstanding.
-- Run inside the install window, after 20261222230000 and before 20261222240000.
begin;set local lock_timeout='5s';set local statement_timeout='30s';
do $$begin
 if not exists(select 1 from pg_catalog.pg_roles where rolname='f2_des_install_window') then raise exception 'DES_WINDOW_REQUIRED';end if;
 if to_regprocedure('f2_eval_private.des_ticket_source_guard()') is null then raise exception 'DES_COMMITMENT_PREREQUISITE';end if;
end$$;
create table f2_eval_private.des_source_commitments(
 bucket_id uuid not null references t2.inventory_buckets(id),order_id text not null check(length(btrim(order_id))>0),
 line_id text not null check(length(btrim(line_id))>0),quantity bigint not null check(quantity>0),primary key(bucket_id,order_id,line_id));
alter table f2_eval_private.des_source_commitments enable row level security;
revoke all on f2_eval_private.des_source_commitments from public,anon,authenticated,service_role;

create function f2_eval_private.des_source_outstanding(p_bucket uuid) returns bigint
language sql volatile security definer set search_path='' as $$
 select coalesce(sum(greatest(c.quantity-coalesce((
   select sum(m.quantity) from f2_eval_private.des_synthetic_ordinary_sources m
    join f2_eval_private.des_excess_sources s on s.id=m.source_id and s.bucket_id=c.bucket_id
    join f2_eval_private.session_current x on x.actor=m.owner and x.day=m.day
    cross join lateral jsonb_array_elements(coalesce(x.payload->'captures','[]'::jsonb)) k
   where m.status in ('reserved','consumed') and k->>'id'=m.capture_id and k->>'orderId'=c.order_id and k->>'lineId'=c.line_id),0),0)),0)::bigint
 from f2_eval_private.des_source_commitments c where c.bucket_id=p_bucket
$$;

create function f2_eval_private.des_source_commitment_guard() returns trigger
language plpgsql security definer set search_path='' as $$
declare b uuid;
begin
 if tg_table_name='inventory_buckets' then b:=new.id;else b:=new.bucket_id;end if;
 -- Deferred: read the committed-to state of the bucket, after the reservation and its mapping are both written.
 -- Lock first, check in a later statement: two writers that only add commitments would otherwise not see each other.
 -- NO KEY UPDATE does not collide with the key share their foreign keys already hold.
 perform 1 from t2.inventory_buckets x where x.id=b for no key update;
 perform 1 from t2.inventory_buckets x where x.id=b and x.scope_id='SYNTHETIC_QA'
   and x.physical_qty-x.reserved_qty>=f2_eval_private.des_source_outstanding(b);
 if not found then raise exception 'DES_SOURCE_COMMITTED' using errcode='23514';end if;
 return null;
end$$;
revoke all on function f2_eval_private.des_source_outstanding(uuid),f2_eval_private.des_source_commitment_guard() from public,anon,authenticated,service_role;

create constraint trigger f2_des_source_commitment after update of physical_qty,reserved_qty on t2.inventory_buckets
 deferrable initially deferred for each row
 when (new.scope_id='SYNTHETIC_QA' and new.physical_qty-new.reserved_qty<old.physical_qty-old.reserved_qty)
 execute function f2_eval_private.des_source_commitment_guard();
create constraint trigger f2_des_source_commitment after insert or update on f2_eval_private.des_source_commitments
 deferrable initially deferred for each row execute function f2_eval_private.des_source_commitment_guard();

-- The source list offers only the free balance.
do $$declare d text;n text;begin
 select pg_get_functiondef('public.f2_eval_excess_sources(date,text)'::regprocedure) into d;
 n:=replace(d,'b.physical_qty-b.reserved_qty,','b.physical_qty-b.reserved_qty-f2_eval_private.des_source_outstanding(b.id),');
 if n=d then raise exception 'DES_COMMITMENT_PATCH';end if;
 execute n;
end$$;

alter table f2_eval_private.des_source_commitments owner to f2_eval_executor;
alter function f2_eval_private.des_source_outstanding(uuid) owner to f2_eval_executor;
alter function f2_eval_private.des_source_commitment_guard() owner to f2_eval_executor;
commit;
