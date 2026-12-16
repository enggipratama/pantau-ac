-- Queue historical mechanic names for review without changing or linking them.
insert into event_mechanic_reviews (event_id, site_id, raw_name, suggested_employee_id, status)
select distinct e.id, e.site_id, trim(n.raw_name), match.id,
       case when match.id is null then 'unmatched' else 'pending' end
from events e
cross join lateral regexp_split_to_table(coalesce(e.mechanic_name, ''), ',') as n(raw_name)
left join lateral (
  select emp.id
  from employees emp
  join employee_sites es on es.employee_id = emp.id and es.site_id = e.site_id and es.active
  where lower(trim(emp.full_name)) = lower(trim(n.raw_name))
    and emp.status = 'Aktif'
  order by emp.id
  limit 1
) match on true
where e.jenis = 'GANTI KOMPONEN'
  and trim(n.raw_name) <> ''
on conflict (event_id, raw_name) do nothing;
