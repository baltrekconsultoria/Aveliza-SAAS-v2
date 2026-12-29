-- F56A.1: closed planning foundation. This schema is not P06 inventory.
-- No client API, grants, policies or operational writers are installed here.
create schema f56_planning;
revoke all on schema f56_planning from public, anon, authenticated, service_role;

create table f56_planning.days (
  id uuid primary key,
  operational_date date not null unique,
  created_at timestamptz not null default now()
);

create table f56_planning.programs (
  id uuid primary key,
  day_id uuid not null references f56_planning.days(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (id, day_id)
);

-- Each revision is a complete immutable-by-contract snapshot; the future writer
-- must serialize on programs and insert the next revision and receipt atomically.
create table f56_planning.revisions (
  program_id uuid not null references f56_planning.programs(id) on delete restrict,
  revision bigint not null check (revision > 0),
  actor_id uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (program_id, revision),
  unique (program_id, revision, actor_id)
);

-- Stable source identity is retained separately from the component. The text
-- identifiers are source-owned, not names or browser-inferred relationships.
create table f56_planning.demands (
  id uuid primary key,
  source_system text not null check (length(btrim(source_system)) between 1 and 100 and source_system = btrim(source_system)),
  source_order_id text not null check (length(btrim(source_order_id)) between 1 and 200 and source_order_id = btrim(source_order_id)),
  source_line_id text not null check (length(btrim(source_line_id)) between 1 and 200 and source_line_id = btrim(source_line_id)),
  component text not null check (component in ('QUANTITY', 'MALE', 'FEMALE')),
  unit text not null check (length(btrim(unit)) between 1 and 40 and unit = btrim(unit)),
  unique (source_system, source_order_id, source_line_id, component, unit)
);

create table f56_planning.distributions (
  id uuid not null,
  program_id uuid not null,
  revision bigint not null,
  demand_id uuid not null references f56_planning.demands(id) on delete restrict,
  quantity numeric(18,3) not null check (quantity > 0),
  route_id uuid not null references public.routes(id) on delete restrict,
  route_line_id uuid not null references public.route_lines(id) on delete restrict,
  purchase_order_id uuid not null references public.purchase_orders(id) on delete restrict,
  purchase_order_item_id uuid not null references public.purchase_order_items(id) on delete restrict,
  destination_id uuid not null references public.destinations(id) on delete restrict,
  route_version integer not null check (route_version > 0),
  primary key (program_id, revision, id),
  foreign key (program_id, revision) references f56_planning.revisions(program_id, revision) on delete restrict
);

create table f56_planning.assignments (
  id uuid not null,
  program_id uuid not null,
  revision bigint not null,
  distribution_id uuid not null,
  resource_system text not null check (length(btrim(resource_system)) between 1 and 100 and resource_system = btrim(resource_system)),
  resource_id text not null check (length(btrim(resource_id)) between 1 and 200 and resource_id = btrim(resource_id)),
  quantity numeric(18,3) not null check (quantity > 0),
  sequence integer not null check (sequence > 0),
  primary key (program_id, revision, id),
  unique (program_id, revision, distribution_id, sequence),
  foreign key (program_id, revision, distribution_id) references f56_planning.distributions(program_id, revision, id) on delete restrict
);

-- The request payload and receipt are stored for exact replay; callers cannot
-- use an actor/request pair for a different payload. Enforcement belongs to the
-- future authenticated writer, in the same transaction as the revision.
create table f56_planning.receipts (
  actor_id uuid not null references auth.users(id) on delete restrict,
  request_id uuid not null,
  day_id uuid not null references f56_planning.days(id) on delete restrict,
  request_payload jsonb not null check (jsonb_typeof(request_payload) = 'object'),
  response_payload jsonb not null check (jsonb_typeof(response_payload) = 'object'),
  created_at timestamptz not null default now(),
  primary key (actor_id, request_id),
  unique (actor_id, request_id, day_id)
);

create table f56_planning.receipt_revisions (
  actor_id uuid not null,
  request_id uuid not null,
  day_id uuid not null,
  program_id uuid not null,
  revision bigint not null,
  primary key (actor_id, request_id, program_id),
  unique (program_id, revision),
  foreign key (actor_id, request_id, day_id) references f56_planning.receipts(actor_id, request_id, day_id) on delete restrict,
  foreign key (program_id, day_id) references f56_planning.programs(id, day_id) on delete restrict,
  foreign key (program_id, revision, actor_id) references f56_planning.revisions(program_id, revision, actor_id) on delete restrict
);

revoke all on all tables in schema f56_planning from public, anon, authenticated, service_role;
alter table f56_planning.days enable row level security;
alter table f56_planning.programs enable row level security;
alter table f56_planning.revisions enable row level security;
alter table f56_planning.demands enable row level security;
alter table f56_planning.distributions enable row level security;
alter table f56_planning.assignments enable row level security;
alter table f56_planning.receipts enable row level security;
alter table f56_planning.receipt_revisions enable row level security;
