-- MANUAL rollback of 0007 (never auto-applied; the appliers skip sub-directories).
-- Only valid while SIS Maco is the ONLY site. With data of a second site the safe
-- rollback is restoring the Neon snapshot/branch taken before the deploy.
-- Run in one transaction:  psql "$URL" -1 -f migrations/rollback/0007_down.sql
do $$
begin
  if (select count(*) from sites) > 1 then
    raise exception 'more than one site: restore the Neon snapshot instead';
  end if;
end $$;

alter table events drop constraint if exists events_unit_fk;
alter table events drop constraint if exists events_komponen_fk;
alter table events drop constraint if exists events_problem_fk;
drop index if exists events_site_unit_day_kind_part_uq;
drop index if exists events_site_unit_idx;
drop index if exists units_site_kategori_idx;
alter table units drop constraint if exists units_pkey;
alter table units drop constraint if exists units_site_fk;
alter table units add primary key (cn_unit);
alter table components drop constraint if exists components_site_nama_key;
alter table components drop constraint if exists components_site_fk;
alter table components add constraint components_nama_key unique (nama);
alter table problems drop constraint if exists problems_site_nama_key;
alter table problems drop constraint if exists problems_site_fk;
alter table problems add constraint problems_nama_key unique (nama);
alter table categories drop constraint if exists categories_site_nama_key;
alter table categories drop constraint if exists categories_site_fk;
alter table categories add constraint categories_nama_key unique (nama);
alter table events add constraint events_cn_unit_fkey foreign key (cn_unit) references units (cn_unit) on update cascade;
alter table events add constraint events_komponen_fkey foreign key (komponen) references components (nama) on update cascade;
alter table events add constraint events_problem_fkey foreign key (problem) references problems (nama) on update cascade;
create index if not exists events_unit_idx on events (cn_unit, tanggal, id);
create unique index if not exists events_unit_day_kind_part_uq on events (cn_unit, tanggal, jenis, (coalesce(komponen, '')));
alter table units add column if not exists site text not null default '';
update units set site = 'SIS MACO' where site = '';
alter table units drop column site_id;
alter table components drop column site_id;
alter table problems drop column site_id;
alter table categories drop column site_id;
alter table events drop column site_id;
drop table if exists user_sites, audit_log, app_assets, "rateLimit";
alter table "user" drop column if exists global_role;
alter table "user" drop column if exists aktif;
alter table "user" drop column if exists must_change_password;
drop table if exists sites;
delete from _migrations where name = '0007_multisite.sql';
