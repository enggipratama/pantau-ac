-- Public display handle; full name and email remain separate.
alter table "user" add column if not exists username varchar(30);
create unique index if not exists users_username_unique_ci
  on "user" (lower(username)) where username is not null;
