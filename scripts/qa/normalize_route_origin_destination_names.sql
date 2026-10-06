-- Local-only QA for normalize_route_origin_destination_names. Run as postgres
-- after applying the migration. All fixtures are rolled back.
begin;

create or replace function pg_temp.qa_assert(p_condition boolean, p_message text)
returns void language plpgsql as $$
begin
  if not coalesce(p_condition, false) then
    raise exception 'NORMALIZE_ROUTE_LOCATION_QA_ASSERTION_FAILED: %', p_message;
  end if;
end;
$$;

do $$
declare
  v_origin_id uuid;
  v_destination_id uuid;
  v_origin_code text;
  v_destination_code text;
  v_error_state text;
begin
  -- N1-N5: exact canonical contract.
  perform pg_temp.qa_assert(public.normalize_route_location_name('Bambúes') = 'BAMBUES', 'N1 Bambúes -> BAMBUES');
  perform pg_temp.qa_assert(public.normalize_route_location_name('  Ica  ') = 'ICA', 'N2 spaces/Ica -> ICA');
  perform pg_temp.qa_assert(public.normalize_route_location_name('José   Gálvez') = 'JOSE GALVEZ', 'N3 Jose Galvez');
  perform pg_temp.qa_assert(public.normalize_route_location_name('Peña') = 'PEÑA', 'N4 preserves Ñ');
  perform pg_temp.qa_assert(public.normalize_route_location_name('TRAPICHE') = 'TRAPICHE', 'N5 already canonical');
  perform pg_temp.qa_assert(public.normalize_route_location_name(E'\tBambúes\n') = 'BAMBUES', 'N6 trims tab/newline');
  perform pg_temp.qa_assert(public.normalize_route_location_name(E' José\t  Gálvez\r\n') = 'JOSE GALVEZ', 'N7 collapses mixed whitespace');
  perform pg_temp.qa_assert(public.normalize_route_location_name(E'\nPeña\t') = 'PEÑA', 'N8 trims mixed whitespace and preserves Ñ');

  -- INSERT: triggers canonicalize names, while generated codes and is_active work normally.
  insert into public.origins (name, is_active)
  values ('  Bambúes   origen QA  ', false)
  returning id, code into v_origin_id, v_origin_code;
  perform pg_temp.qa_assert(
    (select name = 'BAMBUES ORIGEN QA' and code = v_origin_code and not is_active from public.origins where id = v_origin_id),
    'origin INSERT canonicalizes without changing code/is_active'
  );

  insert into public.destinations (name, is_active)
  values ('  Ica   destino QA  ', false)
  returning id, code into v_destination_id, v_destination_code;
  perform pg_temp.qa_assert(
    (select name = 'ICA DESTINO QA' and code = v_destination_code and not is_active from public.destinations where id = v_destination_id),
    'destination INSERT canonicalizes without changing code/is_active'
  );

  -- UPDATE: code and is_active remain untouched by name normalization.
  update public.origins
  set name = '  Peña   origen QA  '
  where id = v_origin_id;
  perform pg_temp.qa_assert(
    (select name = 'PEÑA ORIGEN QA' and code = v_origin_code and not is_active from public.origins where id = v_origin_id),
    'origin UPDATE preserves Ñ, code, and is_active'
  );

  update public.destinations
  set name = '  José   Gálvez   destino QA  '
  where id = v_destination_id;
  perform pg_temp.qa_assert(
    (select name = 'JOSE GALVEZ DESTINO QA' and code = v_destination_code and not is_active from public.destinations where id = v_destination_id),
    'destination UPDATE canonicalizes spacing/accents and preserves code/is_active'
  );

  -- Canonical duplicates still hit the existing normalized-name uniqueness rule.
  insert into public.origins (name) values ('QA DUPLICADO ORIGEN');
  begin
    insert into public.origins (name) values ('  qa   duplicado   origen  ');
    raise exception 'expected origins duplicate violation';
  exception when unique_violation then
    null;
  end;

  insert into public.destinations (name) values ('QA DUPLICADO DESTINO');
  begin
    insert into public.destinations (name) values ('  qa   duplicado   destino  ');
    raise exception 'expected destinations duplicate violation';
  exception when unique_violation then
    null;
  end;

  -- Inputs made blank by normalization remain rejected by existing constraints.
  begin
    insert into public.origins (name) values (E' \t ');
    raise exception 'expected origins blank check violation';
  exception when check_violation then
    null;
  end;

  begin
    insert into public.destinations (name) values (E' \n ');
    raise exception 'expected destinations blank check violation';
  exception when check_violation then
    null;
  end;
end;
$$;

select 'NORMALIZE_ROUTE_LOCATION_QA_PASS' as result;
rollback;
