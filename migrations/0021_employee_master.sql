-- Employee master and verified mechanic identity links.
-- Expand-only: legacy events.mechanic_name remains untouched and is the display fallback.
create table if not exists employees (
  id bigserial primary key,
  nrp text not null,
  full_name text not null check (char_length(trim(full_name)) between 1 and 160),
  job_title text not null default '',
  status text not null default 'Aktif' check (status in ('Aktif', 'Nonaktif')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists employees_nrp_normalized_uq
  on employees (upper(trim(nrp)));
create index if not exists employees_name_idx on employees (lower(full_name));

-- One employee can be assigned to more than one site and can move sites over time.
create table if not exists employee_sites (
  employee_id bigint not null references employees(id) on delete cascade,
  site_id int not null references sites(id) on delete cascade,
  active boolean not null default true,
  assigned_at timestamptz not null default now(),
  ended_at timestamptz,
  primary key (employee_id, site_id),
  check ((active and ended_at is null) or (not active))
);
create index if not exists employee_sites_site_active_idx
  on employee_sites (site_id, active, employee_id);

-- Review each raw name segment independently. Only verified_employee_id creates
-- a trusted link; pending/ambiguous/unmatched rows never change legacy display.
create table if not exists event_mechanic_reviews (
  id bigserial primary key,
  event_id int not null references events(id) on delete cascade,
  site_id int not null references sites(id) on delete cascade,
  raw_name text not null check (char_length(trim(raw_name)) between 1 and 120),
  suggested_employee_id bigint references employees(id) on delete set null,
  verified_employee_id bigint references employees(id) on delete set null,
  status text not null default 'pending'
    check (status in ('pending', 'ambiguous', 'unmatched', 'verified')),
  reviewed_by text references "user"(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (event_id, raw_name),
  check (
    (status = 'verified' and verified_employee_id is not null and reviewed_at is not null)
    or (status <> 'verified' and verified_employee_id is null)
  )
);
create index if not exists event_mechanic_reviews_site_status_idx
  on event_mechanic_reviews (site_id, status, event_id);
create index if not exists event_mechanic_reviews_employee_idx
  on event_mechanic_reviews (verified_employee_id, event_id);

-- Trusted many-to-many relationship used by productivity reports.
create table if not exists event_mechanics (
  event_id int not null references events(id) on delete cascade,
  employee_id bigint not null references employees(id) on delete restrict,
  site_id int not null references sites(id) on delete cascade,
  raw_name_snapshot text not null,
  linked_by text references "user"(id) on delete set null,
  linked_at timestamptz not null default now(),
  primary key (event_id, employee_id)
);
create index if not exists event_mechanics_site_employee_idx
  on event_mechanics (site_id, employee_id, event_id);

comment on column events.mechanic_name is
  'Legacy raw mechanic-name snapshot; preserved for audit and fallback display. Verified identities are in event_mechanics.';
