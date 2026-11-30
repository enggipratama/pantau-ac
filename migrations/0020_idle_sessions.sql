alter table "session" add column if not exists last_interaction_at timestamptz not null default now();
create table if not exists session_security (
 id integer primary key check (id=1),
 enabled boolean not null default true,
 admin_minutes integer not null default 30 check (admin_minutes between 15 and 120),
 viewer_minutes integer not null default 60 check (viewer_minutes between 30 and 120),
 warning_minutes integer not null default 2 check (warning_minutes between 1 and 5)
);
insert into session_security(id) values (1) on conflict do nothing;
