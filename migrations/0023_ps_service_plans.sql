-- Expand-only; no backfill or changes to historic service/part data.
create table if not exists ps_service_plans (
  id bigserial primary key,
  site_id integer not null references sites(id),
  cn_unit text not null,
  milestone_hm integer not null check (milestone_hm >= 0 and milestone_hm <= 999999750 and milestone_hm % 250 = 0),
  kind text not null default 'service' check (kind in ('baseline','service')),
  state text not null check (state in ('planned','pending','verified')),
  planned_date date,
  assigned_employee_id bigint references employees(id) on delete restrict,
  assigned_name text not null default '',
  actual_date date,
  actual_hm integer check (actual_hm >= 0 and actual_hm <= 999999999),
  actual_mechanic_name text not null default '',
  actual_employee_id bigint references employees(id) on delete restrict,
  source_event_id integer references events(id) on delete restrict,
  note text not null default '',
  return_reason text not null default '',
  verified_by text references "user"(id) on delete set null,
  verified_at timestamptz,
  created_by text references "user"(id) on delete set null,
  updated_by text references "user"(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (site_id, cn_unit) references units(site_id,cn_unit) on update cascade,
  unique (site_id, cn_unit, milestone_hm),
  check (kind <> 'baseline' or state = 'verified'),
  check ((state = 'planned' and actual_date is null and actual_hm is null and source_event_id is null and verified_at is null)
      or (state = 'pending' and actual_date is not null and actual_hm is not null and verified_at is null)
      or (state = 'verified' and actual_date is not null and actual_hm is not null and source_event_id is not null and verified_at is not null))
);
create unique index if not exists ps_service_baseline_unique on ps_service_plans(site_id,cn_unit) where kind='baseline';
create unique index if not exists ps_service_open_unique on ps_service_plans(site_id,cn_unit) where state in ('planned','pending');
create unique index if not exists ps_service_source_unique on ps_service_plans(site_id,source_event_id) where source_event_id is not null;
create index if not exists ps_service_site_history_idx on ps_service_plans(site_id,cn_unit,milestone_hm desc);
