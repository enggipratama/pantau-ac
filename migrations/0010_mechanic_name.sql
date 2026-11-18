-- Expand-only: preserve all historical events without inventing mechanic names.
-- UPDATE HM does not require a mechanic and stays null.
alter table events add column if not exists mechanic_name text;
alter table events add constraint events_mechanic_name_length_check
  check (mechanic_name is null or char_length(mechanic_name) <= 120);
comment on column events.mechanic_name is 'Mechanic who performed GANTI KOMPONEN; null for legacy/unknown and UPDATE HM';
