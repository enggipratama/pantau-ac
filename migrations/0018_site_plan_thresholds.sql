-- Site-specific monitoring warning windows; preserve existing Excel-v6 defaults.
alter table sites add column if not exists prepare_months integer not null default 2;
alter table sites add column if not exists urgent_months integer not null default 1;
alter table sites add constraint sites_plan_thresholds_valid check (prepare_months between 1 and 12 and urgent_months between 0 and prepare_months);
