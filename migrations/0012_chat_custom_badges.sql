-- Decorative chat badges are independent from access roles and permissions.
create table if not exists chat_custom_badges (
  id integer generated always as identity primary key,
  label text not null unique check (char_length(trim(label)) between 1 and 20),
  tone text not null default 'steel' check (tone in ('steel', 'blue', 'green', 'amber', 'purple')),
  created_at timestamptz not null default now()
);
create table if not exists chat_user_badges (
  user_id text not null references "user"(id) on delete cascade,
  badge_id integer not null references chat_custom_badges(id) on delete cascade,
  primary key (user_id, badge_id)
);
create index if not exists chat_user_badges_badge_idx on chat_user_badges(badge_id);
