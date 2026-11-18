-- Records for Neon branch snapshots. The copies themselves live in Neon, not in this table.
create table if not exists database_backup_runs (
  id bigint generated always as identity primary key,
  kind text not null check(kind in ('manual','automatic')),
  branch_id text,
  branch_name text,
  status text not null check(status in ('success','failed')),
  error_message text,
  created_at timestamptz not null default now()
);
create index if not exists database_backup_runs_created_idx on database_backup_runs(created_at desc);
