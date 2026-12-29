create role authenticator login;
grant authenticated to authenticator;
create table auth.sessions(id uuid primary key,user_id uuid not null,not_after timestamptz);
create table public.profiles(id uuid primary key,is_active boolean not null);
insert into auth.sessions values ('70000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001',null);
insert into public.profiles values ('00000000-0000-0000-0000-000000000001',true);
