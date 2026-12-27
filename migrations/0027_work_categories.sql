-- The fixed built-ins live in application code, so they exist for every site
-- and cannot be edited/deleted. Custom categories are site-scoped.
create table if not exists work_categories (
  site_id integer not null references sites(id),
  code text not null check (code ~ '^custom-[0-9a-f-]{36}$'),
  nama text not null check (char_length(nama) between 1 and 80),
  behavior text not null check (behavior in ('scheduled','breakdown')),
  updated_at timestamptz not null default now(),
  primary key(site_id,code)
);
create unique index if not exists work_categories_site_name_uq on work_categories(site_id,lower(trim(nama)));
-- Null = infer the established built-in from the current label, otherwise
-- leave unclassified. This additive migration never rewrites history.
alter table problems add column if not exists work_category_code text;
alter table problems add constraint problems_work_category_format check (
  work_category_code is null or work_category_code in
  ('ps250','ps500','ps1000','ps2000','goh','breakdown-schedule','breakdown-unschedule','pi')
  or work_category_code ~ '^custom-[0-9a-f-]{36}$'
);
-- Custom references must belong to the very same site. Built-ins are virtual
-- and therefore produce NULL in this derived FK column.
alter table problems add column if not exists work_category_custom_code text
  generated always as (case when work_category_code like 'custom-%' then work_category_code else null end) stored;
alter table problems add constraint problems_custom_work_category_fk
  foreign key (site_id,work_category_custom_code) references work_categories(site_id,code) on delete restrict;
