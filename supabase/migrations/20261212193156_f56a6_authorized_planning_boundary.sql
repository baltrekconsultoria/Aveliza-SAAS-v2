-- Private transactional composition; no client grants or API activation.
-- Commercial authorization and authoritative demand provenance remain required.
create function f56_planning.authorized_save_batch(p_request uuid,p_day date,p_items jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare actor uuid;
begin
 actor:=f56_planning.check_batch_scope(p_day,p_items);
 return f56_planning.save_batch(actor,p_request,p_day,p_items);
end $$;
create function f56_planning.authorized_read_receipt(p_request uuid,p_day date)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare actor uuid;
begin
 actor:=f56_planning.check_receipt_scope(p_day,p_request);
 return f56_planning.read_receipt(actor,p_request,p_day);
end $$;
revoke all on function f56_planning.authorized_save_batch(uuid,date,jsonb), f56_planning.authorized_read_receipt(uuid,date) from public,anon,authenticated,service_role;

-- Load current snapshot only after day/program scopes, then recheck every
-- current reference. Advisory lock keeps cooperating F56 writers out.
create function f56_planning.authorized_read_program(p_day date,p_program uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare actor uuid; checked uuid; snapshot jsonb;
begin
 if p_day is null or p_program is null then raise exception 'planning.scope_denied' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(31856,3);
 actor:=f56_planning.require_live_identity();
 perform f56_planning.require_reference(actor,p_day,'READ','day',p_day::text);
 perform f56_planning.require_reference(actor,p_day,'READ','program',p_program::text);
 snapshot:=f56_planning.read_program(p_day,p_program);
 if snapshot is null then raise exception 'planning.scope_denied' using errcode='42501'; end if;
 checked:=f56_planning.check_batch_references(p_day,jsonb_build_array(jsonb_build_object('id',p_program,'distributions',snapshot->'distributions')),'READ');
 if checked is distinct from actor then raise exception 'planning.scope_denied' using errcode='42501'; end if;
 return snapshot;
end $$;
revoke all on function f56_planning.authorized_read_program(date,uuid) from public,anon,authenticated,service_role;
