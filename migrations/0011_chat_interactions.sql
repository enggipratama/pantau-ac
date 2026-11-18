-- Chat interactions: reply, edit metadata, reactions and per-user hidden messages.
alter table chat_messages add column if not exists edited_at timestamptz;
alter table chat_messages add column if not exists reply_to_id bigint references chat_messages(id) on delete set null;

create table if not exists chat_message_reactions (
  message_id bigint not null references chat_messages(id) on delete cascade,
  user_id text not null references "user"(id) on delete cascade,
  emoji text not null check (emoji in ('👍','❤️','👏','✅','😂')),
  primary key (message_id, user_id, emoji)
);
create index if not exists chat_message_reactions_message_idx on chat_message_reactions(message_id);

create table if not exists chat_message_hidden (
  message_id bigint not null references chat_messages(id) on delete cascade,
  user_id text not null references "user"(id) on delete cascade,
  primary key (message_id, user_id)
);
create index if not exists chat_message_hidden_user_idx on chat_message_hidden(user_id);
