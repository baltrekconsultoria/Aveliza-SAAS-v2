-- Arranque de infraestructura para CI desechable, NO copia integral de Supabase.
-- Auth.users/sessions y Storage son sustitutos mínimos; Storage es propiedad de
-- postgres para poder aplicar la cadena histórica sin el gestor administrado.
\set ON_ERROR_STOP on
do $$ begin
 if current_database()<>'postgres' or current_user<>'qa_ephemeral' or current_setting('net09.local_test',true) is distinct from 'yes'
 or inet_server_addr() is distinct from '127.0.0.1'::inet then raise exception 'NET09_LOCAL_ONLY';end if;
end $$;
create role postgres login nosuperuser createdb createrole bypassrls replication noinherit password 'synthetic-ci-only';
create role supabase_admin nologin superuser;
create role supabase_auth_admin nologin nosuperuser;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create role authenticator nologin noinherit;
grant authenticated,anon to authenticator with set true, inherit false;
alter database postgres owner to postgres;
alter schema public owner to postgres;
create schema auth authorization supabase_admin;
grant usage,create on schema auth to supabase_auth_admin;
set role supabase_auth_admin;
create table auth.users(id uuid primary key,raw_user_meta_data jsonb not null default '{}'::jsonb);
create table auth.sessions(id uuid primary key,user_id uuid not null,not_after timestamptz);
create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb)$$;
create function auth.uid() returns uuid language sql stable as $$select nullif(auth.jwt()->>'sub','')::uuid$$;
reset role;
grant usage on schema auth to postgres,authenticated,anon,service_role;
grant references,trigger,select on auth.users to postgres;
grant select on auth.sessions to postgres with grant option;
grant execute on function auth.uid(),auth.jwt() to public;
set role postgres;
create schema supabase_migrations authorization postgres;
create table supabase_migrations.schema_migrations(version text primary key);
create schema extensions authorization postgres;
create extension pgcrypto with schema extensions;
create schema storage authorization postgres;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated;
grant select,insert,update,delete on storage.objects to authenticated;
create function storage.foldername(name text) returns text[] language sql immutable as $$select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1]$$;
grant usage on schema public to authenticated,anon,service_role;
create publication supabase_realtime;
reset role;
