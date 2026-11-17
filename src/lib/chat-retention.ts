import type { Sql } from "@/lib/db";

export type ChatRetentionRoomType = "general" | "site" | "dm";

const SECONDS_PER_HOUR = 60 * 60;
const CHAT_RETENTION_SECONDS: Record<ChatRetentionRoomType, number> = {
  general: 24 * SECONDS_PER_HOUR,
  site: 24 * SECONDS_PER_HOUR,
  dm: 30 * 24 * SECONDS_PER_HOUR,
};

export function chatRetentionSeconds(roomType: ChatRetentionRoomType): number {
  return CHAT_RETENTION_SECONDS[roomType];
}

/** Insert a newly sent message with expiry derived only from its server-verified room type. */
export async function insertRetainedChatMessage(
  sql: Sql,
  input: { roomId: number; senderId: string; body: string; roomType: ChatRetentionRoomType },
): Promise<number> {
  const expiresAfterSeconds = chatRetentionSeconds(input.roomType);
  const rows = await sql<{ id: number }>`
    insert into chat_messages (room_id, sender_id, body, expires_at)
    values (
      ${input.roomId}, ${input.senderId}, ${input.body},
      now() + (${expiresAfterSeconds} * interval '1 second')
    )
    returning id`;
  if (!rows.length) throw new Error("Pesan tidak berhasil disimpan.");
  return Number(rows[0].id);
}

/** Physically remove expired messages; mentions and notifications cascade from chat_messages. */
export async function purgeExpiredChatMessages(sql: Sql): Promise<number> {
  const deleted = await sql<{ id: number }>`
    delete from chat_messages
    where expires_at is not null and expires_at <= now()
    returning id`;
  return deleted.length;
}

/** Remove one DM room; existing foreign keys cascade to both participants' history and notices. */
export async function deleteDirectChatRoom(sql: Sql, roomId: number): Promise<boolean> {
  const deleted = await sql<{ id: number }>`
    delete from chat_rooms
    where id = ${roomId} and room_type = 'dm'
    returning id`;
  return deleted.length > 0;
}
