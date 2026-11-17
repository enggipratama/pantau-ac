-- Shared chat, direct messages, in-app unread notifications, and site-scoped presence.
-- This migration is intentionally separate from existing auth/site migrations.

create table if not exists chat_rooms (
  id bigserial primary key,
  room_type text not null check (room_type in ('general', 'site', 'dm')),
  site_id int references sites (id) on delete cascade,
  dm_key text,
  created_at timestamptz not null default now(),
  check (
    (room_type = 'general' and site_id is null and dm_key is null) or
    (room_type = 'site' and site_id is not null and dm_key is null) or
    (room_type = 'dm' and site_id is null and dm_key is not null)
  )
);
create unique index if not exists chat_rooms_general_uq on chat_rooms (room_type) where room_type = 'general';
create unique index if not exists chat_rooms_site_uq on chat_rooms (site_id) where room_type = 'site';
create unique index if not exists chat_rooms_dm_uq on chat_rooms (dm_key) where room_type = 'dm';

create table if not exists chat_room_members (
  room_id bigint not null references chat_rooms (id) on delete cascade,
  user_id text not null references "user" (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);
create index if not exists chat_room_members_user_idx on chat_room_members (user_id, room_id);

create table if not exists chat_messages (
  id bigserial primary key,
  room_id bigint not null references chat_rooms (id) on delete cascade,
  sender_id text not null references "user" (id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists chat_messages_room_id_idx on chat_messages (room_id, id desc);

create table if not exists chat_message_mentions (
  message_id bigint not null references chat_messages (id) on delete cascade,
  user_id text not null references "user" (id) on delete cascade,
  primary key (message_id, user_id)
);
create index if not exists chat_message_mentions_user_idx on chat_message_mentions (user_id, message_id);

create table if not exists chat_notifications (
  id bigserial primary key,
  recipient_id text not null references "user" (id) on delete cascade,
  message_id bigint not null references chat_messages (id) on delete cascade,
  kind text not null check (kind in ('message', 'mention')),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique (recipient_id, message_id)
);
create index if not exists chat_notifications_unread_idx on chat_notifications (recipient_id, created_at desc) where read_at is null;

create table if not exists chat_presence (
  site_id int not null references sites (id) on delete cascade,
  user_id text not null references "user" (id) on delete cascade,
  last_seen_at timestamptz not null default now(),
  primary key (site_id, user_id)
);
create index if not exists chat_presence_site_seen_idx on chat_presence (site_id, last_seen_at desc);

insert into chat_rooms (room_type) values ('general')
on conflict (room_type) where room_type = 'general' do nothing;
