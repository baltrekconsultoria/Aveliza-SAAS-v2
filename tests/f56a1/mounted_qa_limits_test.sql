\set ON_ERROR_STOP on
begin;
set session authorization authenticator;
set role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","aud":"authenticated","is_anonymous":false,"sub":"00000000-0000-0000-0000-000000000001","session_id":"70000000-0000-0000-0000-000000000001","exp":4102444800}',true);
do $$
declare rev bigint; base jsonb; d jsonb; a jsonb; many jsonb; result jsonb;
begin
 select max(revision) into rev from f56_planning.revisions where program_id='20000000-0000-0000-0000-000000000009';
 d:=jsonb_build_object('id','40000000-0000-0000-0000-000000000009','demand_id','30000000-0000-0000-0000-000000000009','demand_version',1,'supply_version',1,'compatibility_version',1,'quantity',25,'route_id','00000000-0000-0000-0000-000000000002','route_line_id','00000000-0000-0000-0000-000000000003','purchase_order_id','00000000-0000-0000-0000-000000000004','purchase_order_item_id','00000000-0000-0000-0000-000000000005','destination_id','00000000-0000-0000-0000-000000000006','route_version',1,'assignments','[]'::jsonb);
 base:=jsonb_build_array(jsonb_build_object('id','20000000-0000-0000-0000-000000000009','expected',rev,'distributions',jsonb_build_array(d)));
 begin perform public.f56a8_qa_save(gen_random_uuid(),'2026-01-01',jsonb_set(base,'{0,distributions,0,quantity}','26')); raise exception 'supply exceeded'; exception when check_violation then if sqlerrm<>'qa.accumulated_limit' then raise; end if; end;
 begin perform public.f56a8_qa_save(gen_random_uuid(),'2026-01-01',jsonb_set(base,'{0,distributions,0,quantity}','31')); raise exception 'demand exceeded'; exception when check_violation then if sqlerrm<>'qa.accumulated_limit' then raise; end if; end;
 a:=jsonb_build_object('id','50000000-0000-0000-0000-000000000019','resource_system','SYNTHETIC_QA','resource_id','QA-A','capacity_version',1,'quantity',16,'sequence',1);
 begin perform public.f56a8_qa_save(gen_random_uuid(),'2026-01-01',jsonb_set(base,'{0,distributions,0,assignments}',jsonb_build_array(a))); raise exception 'capacity exceeded'; exception when check_violation then if sqlerrm<>'qa.accumulated_limit' then raise; end if; end;
 begin perform public.f56a8_qa_save(gen_random_uuid(),'2026-01-01',jsonb_set(base,'{0,distributions,0,demand_version}','2')); raise exception 'stale source accepted'; exception when serialization_failure then if sqlerrm<>'qa.stale_source' then raise; end if; end;
 begin perform public.f56a8_qa_save(gen_random_uuid(),'2026-01-01',jsonb_set(base,'{0,distributions,0,compatibility_version}','2')); raise exception 'stale compatibility accepted'; exception when check_violation then if sqlerrm<>'qa.incompatible_or_stale' then raise; end if; end;
 begin perform public.f56a8_qa_save(gen_random_uuid(),'2026-01-01',jsonb_set(base,'{0,distributions,0,assignments}',jsonb_build_array(jsonb_set(a,'{capacity_version}','2')))); raise exception 'stale capacity accepted'; exception when serialization_failure then if sqlerrm<>'qa.stale_capacity' then raise; end if; end;
 -- Three independent components, two explicitly compatible source lines, no conversion.
 many:=jsonb_build_array(
  jsonb_set(jsonb_set(d,'{quantity}','10'),'{assignments}',jsonb_build_array(jsonb_set(a,'{quantity}','10'))),
  jsonb_set(jsonb_set(jsonb_set(jsonb_set(jsonb_set(jsonb_set(jsonb_set(d,'{id}','"40000000-0000-0000-0000-000000000010"'),'{demand_id}','"30000000-0000-0000-0000-000000000010"'),'{route_id}','"00000000-0000-0000-0000-000000000012"'),'{route_line_id}','"00000000-0000-0000-0000-000000000013"'),'{purchase_order_item_id}','"00000000-0000-0000-0000-000000000014"'),'{quantity}','6'),'{assignments}',jsonb_build_array(jsonb_set(jsonb_set(jsonb_set(a,'{id}','"50000000-0000-0000-0000-000000000020"'),'{resource_id}','"QA-B"'),'{quantity}','6'))),
  jsonb_set(jsonb_set(jsonb_set(jsonb_set(jsonb_set(jsonb_set(jsonb_set(d,'{id}','"40000000-0000-0000-0000-000000000011"'),'{demand_id}','"30000000-0000-0000-0000-000000000011"'),'{route_id}','"00000000-0000-0000-0000-000000000012"'),'{route_line_id}','"00000000-0000-0000-0000-000000000013"'),'{purchase_order_item_id}','"00000000-0000-0000-0000-000000000014"'),'{quantity}','4'),'{assignments}',jsonb_build_array(jsonb_set(jsonb_set(jsonb_set(a,'{id}','"50000000-0000-0000-0000-000000000021"'),'{resource_id}','"QA-B"'),'{quantity}','4')))
 );
 result:=public.f56a8_qa_save('a8000000-0000-0000-0000-000000000001','2026-01-01',jsonb_set(base,'{0,distributions}',many));
 if result#>>'{items,0,revision}'<>(rev+1)::text then raise exception 'multi component save failed'; end if;
 set constraints all immediate;
 if (select count(*) from f56_planning.distributions where program_id='20000000-0000-0000-0000-000000000009' and revision=rev+1)<>3 then raise exception 'component snapshot missing'; end if;
end $$;
reset role;
reset session authorization;
rollback;
select 'F56A8_QA_LIMITS_PASS';
