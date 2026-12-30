-- Optional work metadata on a meter reading. Existing HM rows remain unchanged.
alter table events add column if not exists note text not null default '';
alter table events drop constraint if exists events_check;
alter table events add constraint events_work_shape_check check (
  (jenis = 'UPDATE HM' and komponen is null)
  or (jenis = 'GANTI KOMPONEN' and komponen is not null and problem is not null)
);
alter table events add constraint events_note_length_check check (char_length(note) <= 1000);
comment on column events.mechanic_name is 'Mechanic for recorded work, optional on HM readings; null for legacy or unknown.';
