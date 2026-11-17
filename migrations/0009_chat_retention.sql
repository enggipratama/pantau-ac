-- New messages receive an expiry timestamp in the server API.
-- Existing history intentionally remains NULL and is not backfilled or deleted.
alter table chat_messages
  add column if not exists expires_at timestamptz;

create index if not exists chat_messages_expires_at_idx
  on chat_messages (expires_at)
  where expires_at is not null;
