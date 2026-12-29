-- Retira las funciones y el interruptor. Los saldos, recibos y eventos se conservan.
begin;
drop function public.f2_inventory_post(uuid,text,jsonb);
drop function public.f2_inventory_balance();
drop table t2.f2_inventory_control;
commit;
