\set ON_ERROR_STOP on
create function public.test_items(expected integer) returns jsonb language sql as $$
 select jsonb_build_array(jsonb_build_object('id','20000000-0000-0000-0000-000000000001','expected',expected,'distributions',jsonb_build_array(jsonb_build_object(
 'id','40000000-0000-0000-0000-000000000001','demand_id','30000000-0000-0000-0000-000000000002','quantity',10,
 'route_id','00000000-0000-0000-0000-000000000002','route_line_id','00000000-0000-0000-0000-000000000003',
 'purchase_order_id','00000000-0000-0000-0000-000000000004','purchase_order_item_id','00000000-0000-0000-0000-000000000005',
 'destination_id','00000000-0000-0000-0000-000000000006','route_version',1,'assignments',jsonb_build_array(jsonb_build_object(
 'id','50000000-0000-0000-0000-000000000001','resource_system','fleet','resource_id','truck-1','quantity',10,'sequence',1))))));
$$;
do $$ declare r jsonb; begin
 r:=f56_planning.save_batch('00000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000002','2026-12-11',public.test_items(1));
 if r->>'replayed'<>'false' or r#>>'{items,0,revision}'<>'2' then raise exception 'save failed'; end if;
 r:=f56_planning.save_batch('00000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000002','2026-12-11',public.test_items(1));
 if r->>'replayed'<>'true' then raise exception 'replay failed'; end if;
 if f56_planning.read_receipt('00000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000002','2026-12-11')#>>'{items,0,revision}' <> '2' then raise exception 'receipt failed'; end if;
 if f56_planning.read_program('2026-12-11','20000000-0000-0000-0000-000000000001')->>'revision' <> '2' then raise exception 'read failed'; end if;
 begin
   perform f56_planning.save_batch('00000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000002','2026-12-11',public.test_items(2));
   raise exception 'incompatible replay accepted'; exception when invalid_parameter_value then null; end;
 begin
   perform f56_planning.save_batch('00000000-0000-0000-0000-000000000001',gen_random_uuid(),'2026-12-11',public.test_items(1));
   raise exception 'stale accepted'; exception when serialization_failure then null; end;
 begin
   perform f56_planning.save_batch('00000000-0000-0000-0000-000000000001',gen_random_uuid(),'2026-12-11',
     public.test_items(2) || jsonb_build_array(jsonb_build_object('id','20000000-0000-0000-0000-000000000002','expected',0,'distributions',jsonb_build_array(jsonb_build_object('quantity',1,'assignments','[]'::jsonb,'route_id','00000000-0000-0000-0000-000000000002','route_version',999)))));
   raise exception 'bad batch accepted'; exception when check_violation then null; end;
 if (select max(revision) from f56_planning.revisions where program_id='20000000-0000-0000-0000-000000000001')<>2 then raise exception 'batch did not rollback'; end if;
 begin
   perform f56_planning.save_batch('00000000-0000-0000-0000-000000000001',gen_random_uuid(),'2026-12-11',
     jsonb_set(public.test_items(2),'{0,distributions,0,route_line_id}','"00000000-0000-0000-0000-000000000006"'));
   raise exception 'bad route line accepted'; exception when check_violation then null; end;
 if f56_planning.read_receipt('00000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000002','2026-12-12') is not null then raise exception 'receipt day leak'; end if;
 if has_function_privilege('authenticated','f56_planning.save_batch(uuid,uuid,date,jsonb)','EXECUTE') or has_function_privilege('service_role','f56_planning.read_program(date,uuid)','EXECUTE') then raise exception 'function exposed'; end if;
end $$;
select 'F56A2_WRITER_PASS';
