-- =============================================================================
-- Migration: farm_reference_media
--
-- Checkpoint FARM-REFERENCE-PHOTOS-SUPABASE-STORAGE.
--
-- Farm reference photographs (access/route and destination/entry) are
-- operational knowledge shared by the Granja - reusable by any future Driver
-- routed there - never a Route "evidence"/proof-of-delivery artifact. Storage
-- is Supabase Storage, in a dedicated PRIVATE bucket ('farm-reference-media';
-- verified via storage.buckets that no bucket existed before this migration -
-- nothing pre-existing is touched or reused). No public URLs anywhere:
-- every read resolves a short-lived signed URL client-side from
-- storage_path, which is the only thing ever persisted.
--
-- Authorization is enforced twice, independently, exactly like every other
-- write path in this codebase - never by hiding a button:
--   1. Row Level Security on public.farm_reference_media (the metadata row).
--   2. Storage policies on storage.objects, scoped strictly to bucket_id =
--      'farm-reference-media' (never opened globally), parsing farm_id back
--      out of the object path via storage.foldername().
-- A Driver may only upload for the Granja of one of their own Routes
-- (route.driver_id resolved server-side from auth.uid() via
-- drivers.profile_id - never trusted from the client) once that Route has
-- actually reached the farm (arrived_farm_at is not null) - identical gate
-- to driver_add_farm_note in 20260818120000. Administrator (today's sole
-- farm-catalog manager) can always read/upload/deactivate for any Granja;
-- t1_programmer is read-only, matching the checkpoint's T1 scope for photos.
--
-- Direct table INSERT/UPDATE/SELECT is granted (not hidden behind an RPC):
-- the checkpoint explicitly prefers "upload directamente con supabase-js"
-- when Storage RLS can carry the real authorization, which it can here. A
-- BEFORE UPDATE trigger freezes every ownership/identity column so an UPDATE
-- (administrator-only via RLS) can only ever touch caption/is_active -
-- "no permitir modificación arbitraria de ownership" from the checkpoint.
-- Deactivation is soft (is_active = false); nothing is ever deleted from the
-- table or the bucket in this checkpoint.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Private Storage bucket. Idempotent - only inserted if it doesn't exist
--    yet (confirmed via storage.buckets that it doesn't, before writing this
--    migration).
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'farm-reference-media',
  'farm-reference-media',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

-- -----------------------------------------------------------------------------
-- 2. public.farm_reference_media: metadata only. The bucket holds the file;
--    this table never stores base64/bytea/binary image data.
-- -----------------------------------------------------------------------------
create table public.farm_reference_media (
  id                     uuid        not null default gen_random_uuid(),
  farm_id                uuid        not null,
  route_id               uuid,
  uploaded_by_profile_id uuid        not null,
  media_type             text        not null,
  storage_bucket         text        not null default 'farm-reference-media',
  storage_path           text        not null,
  original_filename      text,
  mime_type              text        not null,
  size_bytes             bigint,
  caption                text,
  created_at             timestamptz not null default now(),
  is_active              boolean     not null default true,

  constraint farm_reference_media_pkey primary key (id),
  constraint farm_reference_media_farm_id_fkey
    foreign key (farm_id) references public.farms (id)
    on update restrict on delete restrict,
  constraint farm_reference_media_route_id_fkey
    foreign key (route_id) references public.routes (id)
    on update restrict on delete restrict,
  constraint farm_reference_media_uploaded_by_profile_id_fkey
    foreign key (uploaded_by_profile_id) references public.profiles (id)
    on update restrict on delete restrict,
  constraint farm_reference_media_media_type_check
    check (media_type in ('access', 'destination')),
  constraint farm_reference_media_storage_bucket_check
    check (storage_bucket = 'farm-reference-media'),
  constraint farm_reference_media_mime_type_check
    check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  constraint farm_reference_media_size_bytes_check
    check (size_bytes is null or (size_bytes > 0 and size_bytes <= 10485760)),
  constraint farm_reference_media_caption_check
    check (caption is null or (caption = pg_catalog.btrim(caption) and pg_catalog.char_length(caption) <= 500)),
  constraint farm_reference_media_storage_path_key
    unique (storage_path)
);

alter table public.farm_reference_media owner to postgres;
comment on table public.farm_reference_media is 'Farm reference photographs (access/route or destination/entry), shared operational knowledge of the Granja - never Route delivery evidence. The bucket (farm-reference-media, private) holds the file; this table holds only metadata. storage_path is the sole persisted pointer - signed URLs are always resolved on demand, never stored.';
comment on column public.farm_reference_media.route_id is 'The Route the uploader was on when the photo was added (Driver uploads), for traceability. Nullable for administrator/catalog uploads, which are not tied to a Route.';
comment on column public.farm_reference_media.storage_path is 'farms/<farm_id>/references/<media_id>.<ext> - generated server-side per upload, never derived from the original filename (never trusted for path/authorization).';
comment on column public.farm_reference_media.is_active is 'Soft delete only. false hides the photo from every read path (gallery, route detail, driver detail); the Storage object itself is left in place for audit, never deleted by this checkpoint.';

create index farm_reference_media_farm_id_idx on public.farm_reference_media (farm_id);
create index farm_reference_media_farm_active_idx on public.farm_reference_media (farm_id) where is_active;
create index farm_reference_media_route_id_idx on public.farm_reference_media (route_id) where route_id is not null;
create index farm_reference_media_uploaded_by_idx on public.farm_reference_media (uploaded_by_profile_id);

-- -----------------------------------------------------------------------------
-- 3. Freeze every identity/ownership column on UPDATE. RLS below only ever
--    lets an administrator reach UPDATE at all; this trigger is the second,
--    independent layer that keeps even that UPDATE to caption/is_active.
-- -----------------------------------------------------------------------------
create function public.farm_reference_media_prevent_reassignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.farm_id is distinct from old.farm_id
     or new.route_id is distinct from old.route_id
     or new.uploaded_by_profile_id is distinct from old.uploaded_by_profile_id
     or new.media_type is distinct from old.media_type
     or new.storage_bucket is distinct from old.storage_bucket
     or new.storage_path is distinct from old.storage_path
     or new.original_filename is distinct from old.original_filename
     or new.mime_type is distinct from old.mime_type
     or new.size_bytes is distinct from old.size_bytes
     or new.created_at is distinct from old.created_at then
    raise exception using errcode = 'P0001', message = 'farm_reference_media.immutable_field';
  end if;
  return new;
end;
$$;

alter function public.farm_reference_media_prevent_reassignment() owner to postgres;

create trigger farm_reference_media_prevent_reassignment_trigger
  before update on public.farm_reference_media
  for each row execute function public.farm_reference_media_prevent_reassignment();

-- -----------------------------------------------------------------------------
-- 4. RLS on the metadata table. Unlike farm_driver_notes (hidden entirely
--    behind farm_reference_summary), this table is read/written directly by
--    the client - the checkpoint's own preference when Storage RLS already
--    carries the real authorization for the file itself.
-- -----------------------------------------------------------------------------
alter table public.farm_reference_media enable row level security;

create policy farm_reference_media_select_operational_and_shared
  on public.farm_reference_media
  for select
  to authenticated
  using (
    (select public.is_active_user())
    and is_active
    and (
      (select public.current_user_role()) in ('administrator'::public.app_role, 't1_programmer'::public.app_role)
      or exists (
        select 1
        from public.routes r
        join public.drivers d on d.id = r.driver_id
        where d.profile_id = (select auth.uid())
          and r.farm_id = farm_reference_media.farm_id
      )
    )
  );

create policy farm_reference_media_insert_administrator
  on public.farm_reference_media
  for insert
  to authenticated
  with check (
    (select public.is_admin())
    and uploaded_by_profile_id = (select auth.uid())
  );

create policy farm_reference_media_insert_driver
  on public.farm_reference_media
  for insert
  to authenticated
  with check (
    (select public.current_user_role()) = 'driver'::public.app_role
    and uploaded_by_profile_id = (select auth.uid())
    and route_id is not null
    and exists (
      select 1
      from public.routes r
      join public.drivers d on d.id = r.driver_id
      where d.profile_id = (select auth.uid())
        and r.id = farm_reference_media.route_id
        and r.farm_id = farm_reference_media.farm_id
        and r.arrived_farm_at is not null
    )
  );

-- Deactivation only (the trigger above blocks anything else); no UPDATE
-- policy exists for driver/t1_programmer, so they cannot reach UPDATE at all.
create policy farm_reference_media_update_administrator
  on public.farm_reference_media
  for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- No DELETE policy anywhere: physical delete is blocked by RLS for every
-- role, matching the checkpoint's soft-delete-only preference.

grant select, insert, update on public.farm_reference_media to authenticated;

-- -----------------------------------------------------------------------------
-- 5. Storage policies, scoped strictly to bucket_id = 'farm-reference-media'
--    (storage.objects itself is never opened globally). Object names follow
--    farms/<farm_id>/references/<media_id>.<ext>; storage.foldername(name)
--    yields {'farms', '<farm_id>', 'references'}, so index 2 is the farm_id
--    to authorize against - never the original filename.
-- -----------------------------------------------------------------------------
create policy farm_reference_media_storage_select
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'farm-reference-media'
    and (
      (select public.is_admin())
      or (select public.current_user_role()) = 't1_programmer'::public.app_role
      or exists (
        select 1
        from public.routes r
        join public.drivers d on d.id = r.driver_id
        where d.profile_id = (select auth.uid())
          and r.farm_id::text = (storage.foldername(name))[2]
      )
    )
  );

create policy farm_reference_media_storage_insert_administrator
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'farm-reference-media'
    and (storage.foldername(name))[1] = 'farms'
    and (storage.foldername(name))[3] = 'references'
    and (select public.is_admin())
  );

create policy farm_reference_media_storage_insert_driver
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'farm-reference-media'
    and (storage.foldername(name))[1] = 'farms'
    and (storage.foldername(name))[3] = 'references'
    and (select public.current_user_role()) = 'driver'::public.app_role
    and exists (
      select 1
      from public.routes r
      join public.drivers d on d.id = r.driver_id
      where d.profile_id = (select auth.uid())
        and r.farm_id::text = (storage.foldername(name))[2]
        and r.arrived_farm_at is not null
    )
  );

-- No UPDATE/DELETE storage policy: objects are immutable and never
-- physically removed by this checkpoint.

-- -----------------------------------------------------------------------------
-- 6. farm_reference_summary(): extend with the Granja's active reference
--    photos. Same two-parameter signature as 20260818120000 (create or
--    replace on the exact same (uuid, boolean) overload - not a new one),
--    so both existing callers (driver_route_detail, route_detail) pick up
--    'media' automatically with no call-site changes. Media is included
--    unconditionally for both roles, per this checkpoint's section 31 (T1
--    now also sees photos, read-only - unlike notes, which stay Driver-only).
-- -----------------------------------------------------------------------------
create or replace function public.farm_reference_summary(p_farm_id uuid, p_include_notes boolean default false)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_farm public.farms%rowtype;
  v_notes jsonb := '[]'::jsonb;
  v_media jsonb;
begin
  select * into v_farm from public.farms where id = p_farm_id;
  if not found then
    return null;
  end if;

  if p_include_notes then
    select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', n.id, 'driver_name', d.full_name, 'note', n.note, 'created_at', n.created_at
      ) order by n.created_at desc), '[]'::jsonb) into v_notes
      from public.farm_driver_notes n
      join public.drivers d on d.id = n.driver_id
     where n.farm_id = p_farm_id and n.is_active;
  end if;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id', m.id, 'media_type', m.media_type,
      'storage_bucket', m.storage_bucket, 'storage_path', m.storage_path,
      'caption', m.caption, 'uploaded_by_name', p.display_name,
      'created_at', m.created_at
    ) order by m.created_at desc), '[]'::jsonb) into v_media
    from public.farm_reference_media m
    join public.profiles p on p.id = m.uploaded_by_profile_id
   where m.farm_id = p_farm_id and m.is_active;

  return pg_catalog.jsonb_build_object(
    'latitude', v_farm.latitude,
    'longitude', v_farm.longitude,
    'estimated_outbound_minutes', v_farm.estimated_outbound_minutes,
    'estimated_return_minutes', v_farm.estimated_return_minutes,
    'outbound_distance_km', v_farm.outbound_distance_km,
    'return_distance_km', v_farm.return_distance_km,
    'notes', v_notes,
    'media', v_media
  );
end;
$$;

comment on function public.farm_reference_summary(uuid, boolean) is
  'Private helper: master geolocation/travel-reference fields for a Granja, its active reference photos (always included), and optionally its active shared Driver notes. Never financial. Not granted to authenticated - only callable from other SECURITY DEFINER route-detail RPCs, which apply their own role checks first.';

commit;
