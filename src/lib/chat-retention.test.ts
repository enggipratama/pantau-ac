import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import type { Sql } from "@/lib/db";
import {
  chatRetentionSeconds,
  deleteDirectChatRoom,
  insertRetainedChatMessage,
  purgeExpiredChatMessages,
} from "@/lib/chat-retention";

const RETENTION_MIGRATION = "0009_chat_retention.sql";

describe("Chat retention and bilateral deletion on disposable PGLite", () => {
  let dir = "";
  let pg: PGlite | undefined;
  let sql: Sql;
  let generalRoomId = 0;
  let siteRoomId = 0;
  let dmRoomId = 0;
  let legacyMessageId = 0;

  const wrap = (run: (text: string, params: unknown[]) => Promise<unknown[]>): Sql => {
    const tagged = ((strings: TemplateStringsArray, ...values: unknown[]) => {
      let text = strings[0];
      for (let index = 0; index < values.length; index += 1) text += `$${index + 1}${strings[index + 1]}`;
      return run(text, values);
    }) as unknown as Sql;
    tagged.query = ((text: string, params: unknown[] = []) => run(text, params)) as Sql["query"];
    return tagged;
  };

  before(async () => {
    dir = mkdtempSync(join(tmpdir(), "pac-chat-retention-"));
    pg = new PGlite(dir);
    await pg.waitReady;
    const migrationDir = new URL("../../migrations/", import.meta.url);
    const files = readdirSync(migrationDir)
      .filter((file) => file.endsWith(".sql") && file < RETENTION_MIGRATION)
      .sort();
    for (const file of files) await pg.exec(readFileSync(new URL(file, migrationDir), "utf8"));

    await pg.query(`insert into "user" (id, name, email, "emailVerified", "createdAt", "updatedAt") values
      ('ret-a', 'Demo A', 'ret-a@example.test', true, now(), now()),
      ('ret-b', 'Demo B', 'ret-b@example.test', true, now(), now())`);

    const generalRows = await pg.query<{ id: number }>("select id from chat_rooms where room_type = 'general' limit 1");
    generalRoomId = generalRows.rows.length
      ? Number(generalRows.rows[0].id)
      : Number((await pg.query<{ id: number }>("insert into chat_rooms (room_type) values ('general') returning id")).rows[0].id);
    const siteId = Number((await pg.query<{ id: number }>("insert into sites (kode, nama) values ('ret-test', 'Retensi') returning id")).rows[0].id);
    siteRoomId = Number((await pg.query<{ id: number }>("insert into chat_rooms (room_type, site_id) values ('site', $1) returning id", [siteId])).rows[0].id);
    dmRoomId = Number((await pg.query<{ id: number }>(
      "insert into chat_rooms (room_type, dm_key) values ('dm', $1) returning id",
      [JSON.stringify(["ret-a", "ret-b"])],
    )).rows[0].id);
    await pg.query("insert into chat_room_members (room_id, user_id) values ($1, 'ret-a'), ($1, 'ret-b')", [dmRoomId]);

    const legacy = await pg.query<{ id: number }>(
      "insert into chat_messages (room_id, sender_id, body) values ($1, 'ret-a', 'Riwayat sebelum retensi') returning id",
      [generalRoomId],
    );
    legacyMessageId = Number(legacy.rows[0].id);

    await pg.exec(readFileSync(new URL(RETENTION_MIGRATION, migrationDir), "utf8"));
    sql = wrap(async (text, params) => (await pg!.query(text, params)).rows);
  });

  after(async () => {
    await pg?.close();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it("adds nullable expiry without backfilling or deleting existing history", async () => {
    const rows = await pg!.query<{ expires_at: string | null; body: string }>(
      "select expires_at, body from chat_messages where id = $1",
      [legacyMessageId],
    );
    assert.deepEqual(rows.rows, [{ expires_at: null, body: "Riwayat sebelum retensi" }]);
    assert.equal(chatRetentionSeconds("general"), 24 * 60 * 60);
    assert.equal(chatRetentionSeconds("site"), 24 * 60 * 60);
    assert.equal(chatRetentionSeconds("dm"), 30 * 24 * 60 * 60);
  });

  it("sets a fresh per-message expiry of 24 hours for rooms and 30 days for DMs", async () => {
    const messages = [
      { id: await insertRetainedChatMessage(sql, { roomId: generalRoomId, senderId: "ret-a", body: "umum baru", roomType: "general" }), seconds: 86400 },
      { id: await insertRetainedChatMessage(sql, { roomId: siteRoomId, senderId: "ret-a", body: "site baru", roomType: "site" }), seconds: 86400 },
      { id: await insertRetainedChatMessage(sql, { roomId: dmRoomId, senderId: "ret-a", body: "dm pertama", roomType: "dm" }), seconds: 2592000 },
      { id: await insertRetainedChatMessage(sql, { roomId: dmRoomId, senderId: "ret-b", body: "dm kedua", roomType: "dm" }), seconds: 2592000 },
    ];
    for (const message of messages) {
      const rows = await pg!.query<{ seconds: number }>(
        "select extract(epoch from (expires_at - created_at))::int as seconds from chat_messages where id = $1",
        [message.id],
      );
      assert.equal(Number(rows.rows[0].seconds), message.seconds);
    }
  });

  it("purges only expired rows and cascades their mention and unread notification", async () => {
    const expiredGeneral = await insertRetainedChatMessage(sql, { roomId: generalRoomId, senderId: "ret-a", body: "akan expired", roomType: "general" });
    const activeSite = await insertRetainedChatMessage(sql, { roomId: siteRoomId, senderId: "ret-a", body: "tetap aktif", roomType: "site" });
    const expiredDm = await insertRetainedChatMessage(sql, { roomId: dmRoomId, senderId: "ret-a", body: "DM expired", roomType: "dm" });
    await pg!.query("update chat_messages set expires_at = now() - interval '1 second' where id in ($1, $2)", [expiredGeneral, expiredDm]);
    await pg!.query("insert into chat_message_mentions (message_id, user_id) values ($1, 'ret-b')", [expiredDm]);
    await pg!.query("insert into chat_notifications (recipient_id, message_id, kind) values ('ret-b', $1, 'mention')", [expiredDm]);

    assert.equal(await purgeExpiredChatMessages(sql), 2);
    assert.equal((await pg!.query("select 1 from chat_messages where id = $1", [expiredGeneral])).rows.length, 0);
    assert.equal((await pg!.query("select 1 from chat_messages where id = $1", [expiredDm])).rows.length, 0);
    assert.equal((await pg!.query("select 1 from chat_messages where id = $1", [activeSite])).rows.length, 1);
    assert.equal((await pg!.query("select 1 from chat_messages where id = $1", [legacyMessageId])).rows.length, 1);
    assert.equal((await pg!.query("select 1 from chat_message_mentions where message_id = $1", [expiredDm])).rows.length, 0);
    assert.equal((await pg!.query("select 1 from chat_notifications where message_id = $1", [expiredDm])).rows.length, 0);
  });

  it("deletes a DM room for both members and cascades all shared history, but refuses other room types", async () => {
    const byA = await insertRetainedChatMessage(sql, { roomId: dmRoomId, senderId: "ret-a", body: "pesan dari A", roomType: "dm" });
    const byB = await insertRetainedChatMessage(sql, { roomId: dmRoomId, senderId: "ret-b", body: "balasan dari B", roomType: "dm" });
    await pg!.query("insert into chat_message_mentions (message_id, user_id) values ($1, 'ret-b')", [byA]);
    await pg!.query("insert into chat_notifications (recipient_id, message_id, kind) values ('ret-b', $1, 'message'), ('ret-a', $2, 'message')", [byA, byB]);

    assert.equal(await deleteDirectChatRoom(sql, dmRoomId), true);
    assert.equal((await pg!.query("select 1 from chat_rooms where id = $1", [dmRoomId])).rows.length, 0);
    assert.equal((await pg!.query("select 1 from chat_messages where id in ($1, $2)", [byA, byB])).rows.length, 0);
    assert.equal((await pg!.query("select 1 from chat_message_mentions where message_id = $1", [byA])).rows.length, 0);
    assert.equal((await pg!.query("select 1 from chat_notifications where message_id in ($1, $2)", [byA, byB])).rows.length, 0);
    assert.equal((await pg!.query("select 1 from chat_room_members where room_id = $1", [dmRoomId])).rows.length, 0);

    assert.equal(await deleteDirectChatRoom(sql, generalRoomId), false);
    assert.equal((await pg!.query("select 1 from chat_rooms where id = $1", [generalRoomId])).rows.length, 1);
  });
});
