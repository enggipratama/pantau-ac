-- Backlog kebutuhan part per unit dan site, terpisah dari histori pemakaian HM.
create table if not exists part_backlogs (
  id bigserial primary key,
  site_id integer not null references sites(id),
  cn_unit text not null,
  component_name text not null,
  kind text not null check (kind in ('corrective', 'preventive')),
  problem text not null default '',
  note text not null default '',
  qty_needed integer not null check (qty_needed > 0 and qty_needed <= 100000),
  qty_received integer not null default 0 check (qty_received >= 0 and qty_received <= qty_needed),
  unit_name text not null default 'pcs',
  priority text not null default 'normal' check (priority in ('normal', 'high', 'critical')),
  procurement_status text not null default 'new' check (procurement_status in ('new','requested','ordered','shipping','partial','available')),
  work_status text not null default 'open' check (work_status in ('open','scheduled','done','cancelled')),
  required_date date,
  target_date date,
  eta_date date,
  request_number text not null default '',
  po_number text not null default '',
  pic text not null default '',
  completed_event_id integer,
  created_by text references "user"(id) on delete set null,
  updated_by text references "user"(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint backlog_unit_fk foreign key (site_id, cn_unit) references units(site_id,cn_unit) on update cascade,
  constraint backlog_component_fk foreign key (site_id, component_name) references components(site_id,nama) on update cascade,
  constraint backlog_completed_event_fk foreign key (completed_event_id) references events(id) on delete restrict,
  constraint backlog_completion_check check ((work_status = 'done') = (completed_event_id is not null))
);
create index if not exists part_backlogs_site_status_idx on part_backlogs(site_id,work_status,priority,created_at desc);
create index if not exists part_backlogs_site_unit_idx on part_backlogs(site_id,cn_unit,id desc);
-- Race-safe duplicate guard; completed/cancelled items never block a new requirement.
create unique index if not exists part_backlogs_active_unique
  on part_backlogs(site_id,cn_unit,component_name,kind)
  where work_status in ('open','scheduled');

create table if not exists backlog_updates (
  id bigserial primary key,
  site_id integer not null references sites(id),
  backlog_id bigint not null references part_backlogs(id) on delete cascade,
  action text not null,
  detail text not null default '',
  before_data jsonb,
  after_data jsonb,
  actor_id text references "user"(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists backlog_updates_history_idx on backlog_updates(site_id,backlog_id,created_at desc,id desc);
create table if not exists backlog_receipts (
  id bigserial primary key,
  site_id integer not null references sites(id),
  backlog_id bigint not null references part_backlogs(id) on delete cascade,
  qty integer not null check(qty>0),
  note text not null default '',
  received_at timestamptz not null default now(),
  actor_id text references "user"(id) on delete set null
);
create index if not exists backlog_receipts_history_idx on backlog_receipts(site_id,backlog_id,received_at desc);
