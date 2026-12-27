-- Additive only: no changes to replacement history, master targets or HM readings.
create table if not exists post_service_reviews (
  id bigserial primary key,
  site_id integer not null references sites(id),
  cn_unit text not null,
  replacement_event_id integer not null,
  evidence jsonb not null check (jsonb_typeof(evidence)='object'),
  state text not null default 'open' check (state in ('open','done','cancelled')),
  outcome text check (outcome in ('planned','failure','other')),
  cause text not null default '',
  action text not null default '',
  verification text not null default '',
  reason text not null default '',
  closed_date date,
  revision integer not null default 1 check (revision > 0),
  created_by text references "user"(id) on delete set null,
  updated_by text references "user"(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (site_id,cn_unit) references units(site_id,cn_unit) on update cascade,
  unique(site_id,replacement_event_id),
  check ((state='open' and closed_date is null)
      or (state='done' and closed_date is not null and outcome is not null and length(trim(cause))>0 and length(trim(action))>0 and length(trim(verification))>0)
      or (state='cancelled' and closed_date is not null and length(trim(reason))>0))
);
create index if not exists post_service_site_unit_idx on post_service_reviews(site_id,cn_unit,state);
