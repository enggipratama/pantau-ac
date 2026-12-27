-- Biodata is scoped to the authorized site membership, not shared across sites.
-- Calculated age and Plan MCU are intentionally not persisted.
create table if not exists employee_biodata (
  employee_id bigint not null,
  site_id int not null,
  birth_date date,
  permit_number text check (permit_number is null or char_length(trim(permit_number)) between 1 and 80),
  permit_expiry date,
  work_location text check (work_location is null or char_length(trim(work_location)) between 1 and 160),
  updated_at timestamptz not null default now(),
  primary key (employee_id, site_id),
  foreign key (employee_id, site_id) references employee_sites(employee_id, site_id) on delete cascade,
  check (birth_date is null or birth_date >= date '1900-01-01'),
  check (permit_expiry is null or permit_expiry >= date '1900-01-01')
);
create index if not exists employee_biodata_site_expiry_idx on employee_biodata (site_id, permit_expiry);
