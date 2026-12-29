-- AVZ-ENTREGA-03: read-only state of one QA day. No names, e-mails or order content.
begin read only;
select set_config('des.day',:'day',true) is not null as ready;
with d as (select current_setting('des.day')::date as day),
 s as (select c.actor,c.revision,c.payload from f2_eval_private.session_current c,d where c.day=d.day)
select jsonb_build_object('day',(select day from d),
 'members',(select count(*) from f2_eval_private.day_members m,d where m.day=d.day and m.revoked_at is null and m.expires_at>clock_timestamp()),
 'exitPermits',(select count(*) from f2_eval_private.des_exit_scope e,d where e.day=d.day and e.revoked_at is null and e.expires_at>clock_timestamp()),
 'sessions',(select coalesce(jsonb_agg(jsonb_build_object('revision',revision,
    'plans',jsonb_array_length(coalesce(payload->'plans','[]')),'captures',jsonb_array_length(coalesce(payload->'captures','[]')),
    'tickets',jsonb_array_length(coalesce(payload->'issuedTickets','[]')),'loadClosures',jsonb_array_length(coalesce(payload->'loadClosures','[]')),
    'departures',jsonb_array_length(coalesce(payload->'exitAuthorizations','[]')))),'[]') from s),
 'sources',(select count(*) from f2_eval_private.des_excess_sources x,d where x.day=d.day),
 'deliveryOperations',(select coalesce(jsonb_object_agg(kind,n),'{}') from (select o.kind,count(*) n from f2_eval_private.rut_operations o,d where o.day=d.day group by o.kind) q),
 'unattendedStops',(select count(*) from f2_eval_private.rut_unattended_stops u,d where u.day=d.day),
 'routeClosures',(select count(*) from f2_eval_private.rut_route_closures z,d where z.day=d.day)) as state;
rollback;
