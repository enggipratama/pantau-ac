alter table events alter column hm drop not null;

insert into events (jenis, cn_unit, tanggal, hm, komponen, problem)
select 'GANTI KOMPONEN', 'DT090-0617', '2026-11-10', null, 'MOTOR BLOWER', 'SCHEDULE'
where not exists (
  select 1 from events
  where cn_unit = 'DT090-0617' and tanggal = '2026-11-10' and komponen = 'MOTOR BLOWER'
);
