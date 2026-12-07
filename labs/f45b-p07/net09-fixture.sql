-- Synthetic standalone database only; not an installation migration.
CREATE SCHEMA net09_t1_private;
CREATE TABLE public.profiles(id uuid PRIMARY KEY,is_active boolean,role text);
CREATE TABLE public.routes(id uuid PRIMARY KEY,purchase_order_id uuid,route_date date);
CREATE TABLE net09_t1_private.route_grants(profile_id uuid,route_id uuid,purchase_order_id uuid,expires_at timestamptz,revoked_at timestamptz,PRIMARY KEY(profile_id,route_id));
INSERT INTO public.profiles VALUES ('00000000-0000-4000-8000-000000000001',true,'net09_viewer');
INSERT INTO public.routes VALUES
 ('00000000-0000-4000-8000-000000000101','00000000-0000-4000-8000-000000000201','2026-12-01'),
 ('00000000-0000-4000-8000-000000000102','00000000-0000-4000-8000-000000000202','2026-11-01'),
 ('00000000-0000-4000-8000-000000000103','00000000-0000-4000-8000-000000000203','2026-10-31');
INSERT INTO net09_t1_private.route_grants VALUES
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000101','00000000-0000-4000-8000-000000000201','2026-12-01 00:00+00',NULL);
