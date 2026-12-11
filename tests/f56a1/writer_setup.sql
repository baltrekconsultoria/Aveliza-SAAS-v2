alter table public.routes add column purchase_order_id uuid, add column destination_id uuid, add column version integer, add column status text;
alter table public.route_lines add column route_id uuid, add column purchase_order_item_id uuid;
alter table public.purchase_order_items add column purchase_order_id uuid;
update public.routes set purchase_order_id='00000000-0000-0000-0000-000000000004',destination_id='00000000-0000-0000-0000-000000000006',version=1,status='scheduled';
update public.route_lines set route_id='00000000-0000-0000-0000-000000000002',purchase_order_item_id='00000000-0000-0000-0000-000000000005';
update public.purchase_order_items set purchase_order_id='00000000-0000-0000-0000-000000000004';
