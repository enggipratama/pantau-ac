alter table "user" add column if not exists share_activity_location boolean not null default false;
alter table chat_presence add column if not exists city text;
