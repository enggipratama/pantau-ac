-- One event per (unit, tanggal, jenis, komponen). UPDATE HM rows have no
-- komponen, so the key uses coalesce(komponen, '') — at most one HM reading per
-- unit per day, at most one replacement of the same part per unit per day.
--
-- Dedupe first (keep the oldest row of each key) so the index can be created on
-- a database that picked up duplicates before this rule existed. The v6 seed
-- has no duplicates, so on a fresh database this delete removes nothing.
delete from events e
using events keep
where keep.cn_unit = e.cn_unit
  and keep.tanggal = e.tanggal
  and keep.jenis = e.jenis
  and coalesce(keep.komponen, '') = coalesce(e.komponen, '')
  and keep.id < e.id;

create unique index if not exists events_unit_day_kind_part_uq
  on events (cn_unit, tanggal, jenis, (coalesce(komponen, '')));
