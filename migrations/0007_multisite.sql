-- Multi-site + roles (EXPAND step). Runs in ONE transaction (scripts/migrate.mjs,
-- PGLite in db.ts): any failed statement or check below rolls the whole file back.
--
-- * sites; every data table gets site_id (NOT NULL, FK). Existing rows -> SIS Maco.
-- * site_id keeps a temporary DEFAULT (SIS Maco) so the PREVIOUS deployment, which
--   still serves traffic while the new one builds, can keep inserting rows.
--   migrations/contract/0008_multisite_contract.sql drops it in a later deploy.
-- * Keys become per site: units (site_id, cn_unit), master names (site_id, nama),
--   0006 event key (site_id, cn_unit, tanggal, jenis, komponen). Event FKs are
--   composite, so an event of site A can never point at a unit/part of site B.
-- * user_sites (admin|viewer per site), "user".global_role (superadmin |
--   viewer_all), "user".aktif, "user".must_change_password, audit_log,
--   app_assets (logo/favicon bytes), rateLimit (Better Auth, storage=database).
-- * Super admin bootstrap: ONLY the first email+password account (the existing
--   owner/admin). Nobody else gets access until a super admin grants it.
-- Manual rollback notes: migrations/rollback/0007_down.sql (never auto-applied).

create temp table _pre_counts on commit drop as
  select 'units' as t, count(*)::bigint as n from units
  union all select 'components', count(*) from components
  union all select 'problems', count(*) from problems
  union all select 'categories', count(*) from categories
  union all select 'events', count(*) from events;

create table if not exists sites (
  id serial primary key,
  kode text not null unique check (kode ~ '^[a-z0-9][a-z0-9-]{1,19}$'),
  nama text not null,
  lokasi text not null default '',
  aktif boolean not null default true,
  created_at timestamptz not null default now()
);
insert into sites (kode, nama, lokasi) values ('maco', 'SIS Maco', '')
  on conflict (kode) do nothing;

-- 1. site_id on every data table, backfilled to SIS Maco.
do $$
declare
  maco int := (select id from sites where kode = 'maco');
  t text;
begin
  foreach t in array array['units', 'components', 'problems', 'categories', 'events'] loop
    execute format('alter table %I add column if not exists site_id int', t);
    execute format('update %I set site_id = %s where site_id is null', t, maco);
    execute format('alter table %I alter column site_id set not null', t);
    execute format('alter table %I alter column site_id set default %s', t, maco);
  end loop;
end $$;

-- 2. Drop every FK on events and every single-column unique on master names
--    (looked up by definition, not by name, so it works whatever they are called).
do $$
declare r record;
begin
  for r in select conname from pg_constraint where conrelid = 'events'::regclass and contype = 'f' loop
    execute format('alter table events drop constraint %I', r.conname);
  end loop;
  for r in
    select c.conrelid::regclass::text as tbl, c.conname
    from pg_constraint c
    where c.contype = 'u'
      and c.conrelid in ('components'::regclass, 'problems'::regclass, 'categories'::regclass)
      and array_length(c.conkey, 1) = 1
  loop
    execute format('alter table %I drop constraint %I', r.tbl, r.conname);
  end loop;
  for r in select conname from pg_constraint where conrelid = 'units'::regclass and contype = 'p' loop
    execute format('alter table units drop constraint %I', r.conname);
  end loop;
end $$;

alter table units add constraint units_pkey primary key (site_id, cn_unit);
alter table units add constraint units_site_fk foreign key (site_id) references sites (id);
alter table components add constraint components_site_nama_key unique (site_id, nama);
alter table components add constraint components_site_fk foreign key (site_id) references sites (id);
alter table problems add constraint problems_site_nama_key unique (site_id, nama);
alter table problems add constraint problems_site_fk foreign key (site_id) references sites (id);
alter table categories add constraint categories_site_nama_key unique (site_id, nama);
alter table categories add constraint categories_site_fk foreign key (site_id) references sites (id);

alter table events add constraint events_unit_fk foreign key (site_id, cn_unit)
  references units (site_id, cn_unit) on update cascade;
alter table events add constraint events_komponen_fk foreign key (site_id, komponen)
  references components (site_id, nama) on update cascade;
alter table events add constraint events_problem_fk foreign key (site_id, problem)
  references problems (site_id, nama) on update cascade;

drop index if exists events_unit_idx;
create index if not exists events_site_unit_idx on events (site_id, cn_unit, tanggal, id);
drop index if exists events_unit_day_kind_part_uq;
create unique index if not exists events_site_unit_day_kind_part_uq
  on events (site_id, cn_unit, tanggal, jenis, (coalesce(komponen, '')));
create index if not exists units_site_kategori_idx on units (site_id, kategori);

-- 3. Users, access, audit, assets, rate limit.
alter table "user" add column if not exists global_role text
  check (global_role in ('superadmin', 'viewer_all'));
alter table "user" add column if not exists aktif boolean not null default true;
alter table "user" add column if not exists must_change_password boolean not null default false;

create table if not exists user_sites (
  user_id text not null references "user" (id) on delete cascade,
  site_id int not null references sites (id) on delete cascade,
  role text not null check (role in ('admin', 'viewer')),
  granted_by text references "user" (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (user_id, site_id)
);
create index if not exists user_sites_site_idx on user_sites (site_id);

create table if not exists audit_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  user_id text references "user" (id) on delete set null,
  user_email text,
  site_id int references sites (id) on delete set null,
  aksi text not null,
  entitas text not null,
  entitas_id text,
  ringkasan text not null default '',
  before jsonb,
  after jsonb
);
create index if not exists audit_log_at_idx on audit_log (at desc, id desc);
create index if not exists audit_log_site_at_idx on audit_log (site_id, at desc);
create index if not exists audit_log_user_at_idx on audit_log (user_id, at desc);

create table if not exists app_assets (
  kind text primary key check (kind in ('logo', 'favicon')),
  mime text not null,
  bytes bytea not null,
  sha256 text not null,
  updated_at timestamptz not null default now()
);

create table if not exists "rateLimit" (
  "id" text not null primary key,
  "key" text not null unique,
  "count" integer not null,
  "lastRequest" bigint not null
);

-- Logo: copy the old data-URL setting into app_assets (the old row stays until
-- the contract step so the previous deployment keeps showing it).
insert into app_assets (kind, mime, bytes, sha256)
select 'logo',
       substring(value from '^data:([a-z/+-]+);'),
       decode(substring(value from ',(.*)$'), 'base64'),
       encode(sha256(decode(substring(value from ',(.*)$'), 'base64')), 'hex')
from app_settings
where key = 'logo' and value ~ '^data:image/(png|jpeg|webp);base64,'
on conflict (kind) do nothing;

-- Super admin = the first email+password account (same rule as the old owner).
update "user" set global_role = 'superadmin'
where id = (
  select u.id from "user" u
  where exists (select 1 from "account" a where a."userId" = u.id and a."providerId" = 'credential')
  order by u."createdAt" asc, u.id asc
  limit 1
) and not exists (select 1 from "user" where global_role = 'superadmin');

-- 4. Checks: nothing lost, nothing unassigned.
do $$
declare r record; now_n bigint;
begin
  for r in select t, n from _pre_counts loop
    execute format('select count(*) from %I', r.t) into now_n;
    if now_n <> r.n then
      raise exception 'multisite: % rows changed (% -> %)', r.t, r.n, now_n;
    end if;
    execute format('select count(*) from %I where site_id is null', r.t) into now_n;
    if now_n <> 0 then
      raise exception 'multisite: % has % rows without site_id', r.t, now_n;
    end if;
  end loop;
end $$;

-- 5. Branding defaults live in app_settings (the single source; Pengaturan → Website).
insert into app_settings (key, value) values
  ('brand.name', 'Pantau AC'),
  ('brand.short_name', 'Pantau AC'),
  ('brand.accent', ''),
  ('brand.footer', '')
on conflict (key) do nothing;
