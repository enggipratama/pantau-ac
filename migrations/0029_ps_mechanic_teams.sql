-- Expand-only teams. Historical single assignments remain in the original FK columns.
create table if not exists ps_service_mechanics (
  ps_id bigint not null references ps_service_plans(id) on delete cascade,
  employee_id bigint not null references employees(id) on delete restrict,
  role text not null check (role in ('assigned','actual')),
  primary key (ps_id,role,employee_id)
);
create index if not exists ps_service_mechanics_employee_idx on ps_service_mechanics(employee_id);
