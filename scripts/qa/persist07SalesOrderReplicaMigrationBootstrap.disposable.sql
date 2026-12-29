-- Disposable Supabase-compatible prerequisites. Never apply to hosted Supabase.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE ROLE authenticator LOGIN NOINHERIT PASSWORD 'p07-authenticator-disposable';
GRANT anon,authenticated,service_role TO authenticator WITH INHERIT FALSE, SET TRUE;
CREATE SCHEMA auth;
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid NOT NULL,not_after timestamptz);
ALTER TABLE auth.sessions ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE SET search_path=''
AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
CREATE TYPE public.app_role AS ENUM ('administrator','buyer','t1_programmer','driver','qa_viewer');
CREATE TABLE public.profiles(id uuid PRIMARY KEY,role public.app_role NOT NULL,is_active boolean NOT NULL DEFAULT true);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE SCHEMA extensions;
CREATE EXTENSION pgcrypto WITH SCHEMA extensions;
CREATE SCHEMA persist07_identity_review;
CREATE TABLE persist07_identity_review.sentinel(id integer PRIMARY KEY);
INSERT INTO persist07_identity_review.sentinel VALUES(701);
CREATE SCHEMA persist07_rpc_review;
CREATE TABLE persist07_rpc_review.sentinel(id integer PRIMARY KEY);
INSERT INTO persist07_rpc_review.sentinel VALUES(702);
CREATE TABLE public.purchase_orders(id uuid PRIMARY KEY,marker text NOT NULL);
CREATE TABLE public.purchase_order_items(id uuid PRIMARY KEY,purchase_order_id uuid NOT NULL REFERENCES public.purchase_orders(id),marker text NOT NULL);
INSERT INTO public.purchase_orders VALUES('b0722000-0000-4000-8000-000000000901','T1_SENTINEL');
INSERT INTO public.purchase_order_items VALUES('b0722000-0000-4000-8000-000000000902','b0722000-0000-4000-8000-000000000901','T1_ITEM_SENTINEL');

-- Reproduce the connected Supabase managed postgres privilege profile without
-- attempting to demote PostgreSQL's immutable bootstrap superuser. The migration
-- and QA connect as postgres_managed, which owns this disposable database.
CREATE ROLE postgres_managed LOGIN NOSUPERUSER CREATEDB CREATEROLE
  BYPASSRLS REPLICATION PASSWORD 'p07-migration-disposable';
GRANT anon,authenticated,service_role,authenticator TO postgres_managed
  WITH INHERIT TRUE, SET TRUE;
GRANT USAGE ON SCHEMA auth TO postgres_managed;
GRANT USAGE ON SCHEMA extensions TO postgres_managed WITH GRANT OPTION;
GRANT SELECT ON auth.sessions,public.profiles TO postgres_managed;
GRANT INSERT ON auth.sessions,public.profiles TO postgres_managed;
GRANT REFERENCES ON public.profiles TO postgres_managed;
GRANT USAGE ON SCHEMA persist07_identity_review,persist07_rpc_review TO postgres_managed;
GRANT SELECT ON persist07_identity_review.sentinel,persist07_rpc_review.sentinel TO postgres_managed;
GRANT SELECT ON public.purchase_orders,public.purchase_order_items TO postgres_managed;
GRANT EXECUTE ON FUNCTION auth.uid() TO postgres_managed;
GRANT EXECUTE ON FUNCTION extensions.digest(bytea,text) TO postgres_managed WITH GRANT OPTION;
ALTER DATABASE aveliza_persist07_sales_migration_disposable OWNER TO postgres_managed;
