-- Additive only: no modification or auto-classification of historical work.
create table if not exists pica_cases (
  id bigserial primary key,
  site_id integer not null references sites(id),
  cn_unit text not null,
  anchor_date date not null,
  evidence jsonb not null check (jsonb_typeof(evidence) = 'array' and jsonb_array_length(evidence) >= 2),
  state text not null default 'open' check (state in ('open','done','cancelled')),
  root_cause text not null default '',
  action text not null default '',
  pic text not null default '',
  target_date date,
  verification text not null default '',
  reason text not null default '',
  closed_date date,
  revision integer not null default 1 check (revision > 0),
  created_by text references "user"(id) on delete set null,
  updated_by text references "user"(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (site_id, cn_unit) references units(site_id,cn_unit) on update cascade,
  unique(site_id,cn_unit,anchor_date),
  check ((state='open' and closed_date is null)
      or (state='done' and closed_date is not null and length(trim(root_cause))>0 and length(trim(action))>0 and length(trim(verification))>0)
      or (state='cancelled' and closed_date is not null and length(trim(reason))>0))
);
create index if not exists pica_site_state_idx on pica_cases(site_id,state,anchor_date desc);
