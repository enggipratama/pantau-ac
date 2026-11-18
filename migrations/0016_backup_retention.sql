alter table database_backup_runs add column if not exists deleted_at timestamptz;
