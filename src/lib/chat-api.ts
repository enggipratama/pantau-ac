import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { signedIn } from "@/lib/app-auth";
import { getSql, withTransaction, type Sql } from "@/lib/db";
import { siteKode } from "@/lib/schemas";
import { requireSite, sitesFor } from "@/lib/access.server";
import { deleteDirectChatRoom, insertRetainedChatMessage, purgeExpiredChatMessages, type ChatRetentionRoomType } from "@/lib/chat-retention";

const overviewInput = z.object({ site: siteKode, onlineSite: z.union([siteKode, z.literal("__all__")]).optional() });
const roomInput = z.object({ site: siteKode, roomId: z.number().int().positive() });
const messageInput = roomInput;
const startDmInput = z.object({ site: siteKode, targetUserId: z.string().min(1).max(160) });
const sendInput = roomInput.extend({
  body: z.string().min(1).max(2000),
  mentionUserIds: z.array(z.string().min(1).max(160)).max(12),
  replyToId: z.number().int().positive().nullable().optional(),
});

export type ChatPerson = { id: string; name: string; image: string | null; role: string; online?: boolean; lastSeenAt?: string | null; city?: string | null; lastLoginAt?: string | null };
export type ChatConversation = {
  roomId: number;
  peerId: string;
  peerName: string;
  peerImage: string | null;
  lastMessage: string | null;
  lastAt: string | null;
  unread: number;
};
export type ChatMessage = {
  id: number;
  senderId: string;
  senderName: string;
  body: string;
  createdAt: string;
  senderRole: string;
  customBadges: Array<{ id: number; label: string; tone: "steel" | "blue" | "green" | "amber" | "purple" }>;
  isUnread: boolean;
  editedAt: string | null;
  replyToId: number | null;
  replyToName: string | null;
  replyToBody: string | null;
  reactions: Array<{ emoji: string; count: number; mine: boolean }>;
};

type RoomType = ChatRetentionRoomType;
type RoomRow = { id: number; room_type: RoomType; site_id: number | null };

async function ensureGeneralRoom(sql: Sql): Promise<number> {
  const inserted = await sql<{ id: number }>`
    insert into chat_rooms (room_type) values ('general')
    on conflict (room_type) where room_type = 'general' do nothing
    returning id`;
  if (inserted.length) return Number(inserted[0].id);
  const rows = await sql<{ id: number }>`select id from chat_rooms where room_type = 'general' limit 1`;
  if (!rows.length) throw new Error("Ruang chat umum belum tersedia.");
  return Number(rows[0].id);
}

async function ensureSiteRoom(sql: Sql, siteId: number): Promise<number> {
  const inserted = await sql<{ id: number }>`
    insert into chat_rooms (room_type, site_id) values ('site', ${siteId})
    on conflict (site_id) where room_type = 'site' do nothing
    returning id`;
  if (inserted.length) return Number(inserted[0].id);
  const rows = await sql<{ id: number }>`select id from chat_rooms where room_type = 'site' and site_id = ${siteId} limit 1`;
  if (!rows.length) throw new Error("Ruang chat site belum tersedia.");
  return Number(rows[0].id);
}

async function activePeople(sql: Sql, siteId: number, global: boolean): Promise<ChatPerson[]> {
  if (global) {
    const rows = await sql<ChatPerson>`
      select distinct u.id, coalesce(u.username, u.name) as name, u.image,
        case when u.global_role = 'superadmin' then 'Superadmin'
            when exists (select 1 from user_sites rank_site where rank_site.user_id = u.id and rank_site.role = 'admin') then 'Admin Site'
            when u.global_role = 'viewer_all' then 'Viewer All'
            else 'Viewer' end as role
      from "user" u
      where u.aktif = true
        and (u.global_role is not null or exists (
          select 1 from user_sites ux join sites sx on sx.id = ux.site_id
          where ux.user_id = u.id and sx.aktif = true
        ))
      order by name, u.id`;
    return rows;
  }
  const rows = await sql<ChatPerson>`
    select distinct u.id, coalesce(u.username, u.name) as name, u.image,
      case when u.global_role = 'superadmin' then 'Superadmin'
            when exists (select 1 from user_sites rank_site where rank_site.user_id = u.id and rank_site.role = 'admin') then 'Admin Site'
            when u.global_role = 'viewer_all' then 'Viewer All'
            else 'Viewer' end as role,
      (select to_char(p.last_seen_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
       from chat_presence p where p.user_id = u.id and p.site_id = ${siteId} limit 1) as "lastSeenAt",
      case when u.share_activity_location then (select p.city from chat_presence p where p.user_id=u.id and p.site_id=${siteId} limit 1) else null end as city,
      (select to_char(max(l.at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') from audit_log l where l.user_id=u.id and l.aksi='login_berhasil') as "lastLoginAt",
      case when u.share_activity_location then (select p.city from chat_presence p where p.user_id=u.id and p.site_id=${siteId} limit 1) else null end as city,
      (select to_char(max(l.at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') from audit_log l where l.user_id=u.id and l.aksi='login_berhasil') as "lastLoginAt"
    from "user" u
    left join user_sites us on us.user_id = u.id and us.site_id = ${siteId}
    where u.aktif = true
      and (u.global_role in ('superadmin', 'viewer_all') or us.site_id = ${siteId})
    order by name, u.id`;
  return rows;
}

/** Ensure the caller can only address a general room, their requested site room, or a shared-site DM. */
async function authorizedRoom(sql: Sql, userId: string, siteId: number, roomId: number): Promise<RoomRow | null> {
  const rows = await sql<RoomRow>`
    select r.id, r.room_type, r.site_id
    from chat_rooms r
    where r.id = ${roomId}
      and (
        r.room_type = 'general'
        or (r.room_type = 'site' and r.site_id = ${siteId})
        or (
          r.room_type = 'dm'
          and exists (select 1 from chat_room_members mine where mine.room_id = r.id and mine.user_id = ${userId})
          and exists (
            select 1
            from chat_room_members peer_member
            join "user" peer on peer.id = peer_member.user_id
            where peer_member.room_id = r.id and peer.id <> ${userId} and peer.aktif = true
              and (
                peer.global_role in ('superadmin', 'viewer_all')
                or exists (select 1 from user_sites peer_site where peer_site.user_id = peer.id and peer_site.site_id = ${siteId})
              )
          )
        )
      )
    limit 1`;
  return rows[0] ?? null;
}

async function ensureDmRoom(sql: Sql, userId: string, peerId: string): Promise<number> {
  const pair = [userId, peerId].sort();
  const dmKey = JSON.stringify(pair);
  const inserted = await sql<{ id: number }>`
    insert into chat_rooms (room_type, dm_key) values ('dm', ${dmKey})
    on conflict (dm_key) where room_type = 'dm' do nothing
    returning id`;
  let roomId: number;
  if (inserted.length) roomId = Number(inserted[0].id);
  else {
    const existing = await sql<{ id: number }>`select id from chat_rooms where room_type = 'dm' and dm_key = ${dmKey} limit 1`;
    if (!existing.length) throw new Error("Percakapan langsung belum tersedia.");
    roomId = Number(existing[0].id);
  }
  await sql`insert into chat_room_members (room_id, user_id) values (${roomId}, ${userId}) on conflict do nothing`;
  await sql`insert into chat_room_members (room_id, user_id) values (${roomId}, ${peerId}) on conflict do nothing`;
  return roomId;
}

async function messageRows(sql: Sql, roomId: number, viewerId: string): Promise<ChatMessage[]> {
  const rows = await sql<Omit<ChatMessage, "reactions" | "customBadges">>`
    select m.id, m.sender_id as "senderId", coalesce(u.username, u.name, 'Pengguna') as "senderName",
      m.body, to_char(m.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "createdAt",
      case when u.global_role = 'superadmin' then 'Superadmin'
            when exists (select 1 from user_sites rank_site where rank_site.user_id = u.id and rank_site.role = 'admin') then 'Admin Site'
            when u.global_role = 'viewer_all' then 'Viewer All'
            else 'Viewer' end as "senderRole",
      exists (
        select 1 from chat_notifications n
        where n.message_id = m.id and n.recipient_id = ${viewerId} and n.read_at is null
      ) as "isUnread",
      to_char(m.edited_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "editedAt",
      m.reply_to_id as "replyToId",
      coalesce(ru.username, ru.name, 'Pengguna') as "replyToName", rm.body as "replyToBody"
    from (
      select id, sender_id, body, created_at, edited_at, reply_to_id from chat_messages
      where room_id = ${roomId} and (expires_at is null or expires_at > now())
        and not exists (select 1 from chat_message_hidden h where h.message_id = chat_messages.id and h.user_id = ${viewerId})
      order by id desc limit 60
    ) m
    left join "user" u on u.id = m.sender_id
    left join chat_messages rm on rm.id = m.reply_to_id and rm.room_id = ${roomId}
    left join "user" ru on ru.id = rm.sender_id
    order by m.id asc`;
  if (!rows.length) return [];
  const ids = rows.map((r) => Number(r.id));
  const reactionRows = await sql.query<{ message_id: number; emoji: string; total: number; mine: boolean }>(
    `select message_id, emoji, count(*)::int as total, bool_or(user_id = $2) as mine
     from chat_message_reactions where message_id = any($1::bigint[]) group by message_id, emoji`,
    [ids, viewerId],
  );
  const senderIds = [...new Set(rows.map((row) => row.senderId))];
  const badges = await sql.query<{ user_id: string; id: number; label: string; tone: ChatMessage["customBadges"][number]["tone"] }>(
    `select ub.user_id, b.id, b.label, b.tone from chat_user_badges ub
     join chat_custom_badges b on b.id = ub.badge_id
     where ub.user_id = any($1::text[]) order by lower(b.label)`,
    [senderIds],
  );
  return rows.map((row) => ({
    ...row,
    customBadges: badges.filter((badge) => badge.user_id === row.senderId).slice(0, 2)
      .map(({ id, label, tone }) => ({ id: Number(id), label, tone })),
    id: Number(row.id),
    replyToId: row.replyToId == null ? null : Number(row.replyToId),
    reactions: reactionRows.filter((rx) => Number(rx.message_id) === Number(row.id))
      .map((rx) => ({ emoji: rx.emoji, count: Number(rx.total), mine: rx.mine })),
  }));
}

export const getChatOverview = createServerFn({ method: "GET" })
  .middleware([signedIn])
  .validator(overviewInput)
  .handler(async ({ data, context }) => {
    const access = await requireSite(context.userId, data.site, "read");
    const allSites = await sitesFor(access.viewer);
    const mayChooseOnlineSite = access.viewer.globalRole === "superadmin" || allSites.some((site) => site.role === "admin");
    const onlineSiteCode = mayChooseOnlineSite ? (data.onlineSite ?? data.site) : data.site;
    const onlineAllSites = mayChooseOnlineSite && onlineSiteCode === "__all__";
    const onlineAccess = onlineAllSites ? null : onlineSiteCode === data.site
      ? access : await requireSite(context.userId, onlineSiteCode, "read");
    const sql = await getSql();
    const generalRoomId = await ensureGeneralRoom(sql);
    const siteRoomId = await ensureSiteRoom(sql, access.site.id);

    // All Site presence is scoped to sites the caller can read. Deduplicate users active in multiple sites.
    const scopeIds = onlineAllSites ? allSites.map(site => site.kode) : [onlineAccess!.site.kode];
    const onlinePresence = sql.query<ChatPerson>(
      `select u.id, coalesce(u.username,u.name) as name, u.image,
       to_char(p.last_seen_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "lastSeenAt",
       case when u.share_activity_location then p.city else null end as city,
       (select to_char(max(l.at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') from audit_log l where l.user_id=u.id and l.aksi='login_berhasil') as "lastLoginAt"
       from "user" u
       left join lateral (select cp.last_seen_at, cp.city from chat_presence cp join sites s on s.id=cp.site_id where cp.user_id=u.id and s.aktif and s.kode=any($1::text[]) order by cp.last_seen_at desc limit 1) p on true
       where u.aktif and (u.global_role in ('superadmin','viewer_all') or exists (select 1 from user_sites us join sites s on s.id=us.site_id where us.user_id=u.id and s.aktif and s.kode=any($1::text[])))
       order by p.last_seen_at desc nulls last, u.name`, [scopeIds]);
    const preference = await sql<{share:boolean}>`select share_activity_location as share from "user" where id=${context.userId}`;
    const [sitePeople, generalPeople, conversations, onlineRows, unreadRows] = await Promise.all([
      activePeople(sql, access.site.id, false),
      activePeople(sql, access.site.id, true),
      sql<{ roomId: number; peerId: string; peerName: string; peerImage: string | null; lastMessage: string | null; lastAt: string | null }>`
        select r.id as "roomId", peer.id as "peerId", coalesce(peer.username, peer.name) as "peerName", peer.image as "peerImage",
          (select m.body from chat_messages m where m.room_id = r.id and (m.expires_at is null or m.expires_at > now()) and not exists (select 1 from chat_message_hidden h where h.message_id = m.id and h.user_id = ${context.userId}) order by m.id desc limit 1) as "lastMessage",
          (select to_char(m.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
             from chat_messages m where m.room_id = r.id and (m.expires_at is null or m.expires_at > now()) order by m.id desc limit 1) as "lastAt"
        from chat_rooms r
        join chat_room_members mine on mine.room_id = r.id and mine.user_id = ${context.userId}
        join chat_room_members peer_member on peer_member.room_id = r.id and peer_member.user_id <> ${context.userId}
        join "user" peer on peer.id = peer_member.user_id and peer.aktif = true
        where r.room_type = 'dm'
          and (
            peer.global_role in ('superadmin', 'viewer_all')
            or exists (select 1 from user_sites peer_site where peer_site.user_id = peer.id and peer_site.site_id = ${access.site.id})
          )
        order by (select max(m.id) from chat_messages m where m.room_id = r.id and (m.expires_at is null or m.expires_at > now())) desc nulls last, peer.name` ,
      onlinePresence,
      sql<{ room_id: number; unread: number }>`
        select m.room_id, count(*)::int as unread
        from chat_notifications n
        join chat_messages m on m.id = n.message_id
        join chat_rooms r on r.id = m.room_id
        where n.recipient_id = ${context.userId} and n.read_at is null
          and (m.expires_at is null or m.expires_at > now())
          and not exists (select 1 from chat_message_hidden h where h.message_id = m.id and h.user_id = ${context.userId})
          and (
            r.room_type = 'general'
            or (r.room_type = 'site' and r.site_id = ${access.site.id})
            or (r.room_type = 'dm' and exists (
              select 1 from chat_room_members mine
              join chat_room_members peer_member on peer_member.room_id = mine.room_id and peer_member.user_id <> ${context.userId}
              join "user" peer on peer.id = peer_member.user_id and peer.aktif = true
              where mine.room_id = r.id and mine.user_id = ${context.userId}
                and (peer.global_role in ('superadmin', 'viewer_all') or exists (
                  select 1 from user_sites peer_site where peer_site.user_id = peer.id and peer_site.site_id = ${access.site.id}
                ))
            ))
          )
        group by m.room_id`,
    ]);

    const unreadByRoom: Record<string, number> = {};
    for (const row of unreadRows) unreadByRoom[String(row.room_id)] = Number(row.unread);
    const dmConversations: ChatConversation[] = conversations.map((item) => ({
      ...item,
      roomId: Number(item.roomId),
      unread: unreadByRoom[String(item.roomId)] ?? 0,
    }));
    const activityUsers = onlineRows.map(person => ({
      ...person, online: Boolean(person.lastSeenAt && Date.now() - new Date(person.lastSeenAt).getTime() < 75_000),
      role: generalPeople.find((p) => p.id === person.id)?.role ?? "Viewer",
    }));
    const onlineUsers = activityUsers.filter(person => person.online);
    const onlineSet = new Set(onlineUsers.map((person) => person.id));
    const peopleWithPresence = sitePeople.filter((person) => person.id !== context.userId)
      .map((person) => ({ ...person, online: Boolean(person.lastSeenAt && Date.now() - new Date(person.lastSeenAt).getTime() < 75_000) }));
    return {
      selfId: context.userId,
      site: { kode: access.site.kode, nama: access.site.nama, role: access.role },
      onlineSite: onlineAllSites ? { kode: "__all__", nama: "All Site" } : { kode: onlineAccess!.site.kode, nama: onlineAccess!.site.nama },
      mayChooseOnlineSite,
      generalRoomId,
      siteRoomId,
      sitePeople: peopleWithPresence,
      generalPeople: generalPeople.filter((person) => person.id !== context.userId).map((person) => ({ ...person, online: onlineSiteCode === data.site && onlineSet.has(person.id) })),
      conversations: dmConversations,
      onlineUsers,
      activityUsers,
      shareLocation: preference[0]?.share ?? false,
      unreadByRoom,
    };
  });

export const getChatMessages = createServerFn({ method: "GET" })
  .middleware([signedIn])
  .validator(messageInput)
  .handler(async ({ data, context }) => {
    const access = await requireSite(context.userId, data.site, "read");
    const sql = await getSql();
    const room = await authorizedRoom(sql, context.userId, access.site.id, data.roomId);
    if (!room) throw new Error("Percakapan tidak ditemukan atau Anda tidak punya akses.");
    return { siteCode:access.site.kode,roomId:Number(room.id),messages: await messageRows(sql, Number(room.id), context.userId) };
  });

export const heartbeatChatPresence = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.object({ site: siteKode }))
  .handler(async ({ data, context }) => {
    const access = await requireSite(context.userId, data.site, "read");
    const sql = await getSql();
    await purgeExpiredChatMessages(sql);
    const { getRequest } = await import("@tanstack/react-start/server");
    const raw = getRequest()?.headers.get("x-vercel-ip-city");
    let city = raw?.slice(0,120) ?? null;
    try { if (city) city = decodeURIComponent(city); } catch { /* keep original */ }
    await sql`
      insert into chat_presence (site_id, user_id, last_seen_at, city)
      values (${access.site.id}, ${context.userId}, now(), (select case when share_activity_location then ${city}::text else null end from "user" where id=${context.userId}))
      on conflict (site_id, user_id) do update set last_seen_at = excluded.last_seen_at, city=excluded.city`;
    return { ok: true as const };
  });

export const startDirectChat = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(startDmInput)
  .handler(async ({ data, context }) => {
    const access = await requireSite(context.userId, data.site, "read");
    if (data.targetUserId === context.userId) throw new Error("Pilih pengguna lain untuk memulai chat.");
    const sql = await getSql();
    await purgeExpiredChatMessages(sql);
    const peers = await sql<{ id: string }>`
      select u.id from "user" u
      where u.id = ${data.targetUserId} and u.aktif = true
        and (u.global_role in ('superadmin', 'viewer_all') or exists (
          select 1 from user_sites us where us.user_id = u.id and us.site_id = ${access.site.id}
        ))
      limit 1`;
    if (!peers.length) throw new Error("Pengguna ini tidak tersedia di site yang dipilih.");
    const roomId = await withTransaction((tx) => ensureDmRoom(tx, context.userId, data.targetUserId));
    return { roomId };
  });

/** Delete the entire DM room and its cascading history for both participants. */
export const deleteDirectChat = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(roomInput)
  .handler(async ({ data, context }) => {
    const access = await requireSite(context.userId, data.site, "read");
    const sql = await getSql();
    await purgeExpiredChatMessages(sql);
    await withTransaction(async (tx) => {
      const room = await authorizedRoom(tx, context.userId, access.site.id, data.roomId);
      if (!room) throw new Error("Percakapan tidak ditemukan atau Anda tidak punya akses.");
      if (room.room_type !== "dm") throw new Error("Hanya pesan langsung yang bisa dihapus sebagai percakapan.");
      const locked = await tx<{ id: number }>`
        select id from chat_rooms where id = ${room.id} and room_type = 'dm' for update`;
      if (!locked.length) throw new Error("Percakapan tidak ditemukan atau sudah dihapus.");
      const deleted = await deleteDirectChatRoom(tx, Number(room.id));
      if (!deleted) throw new Error("Percakapan tidak ditemukan atau sudah dihapus.");
    });
    return { ok: true as const };
  });

export const sendChatMessage = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(sendInput)
  .handler(async ({ data, context }) => {
    const access = await requireSite(context.userId, data.site, "read");
    const body = data.body.trim();
    if (!body) throw new Error("Tulis pesan terlebih dahulu.");
    const mentionUserIds = [...new Set(data.mentionUserIds)].filter((id) => id !== context.userId);
    const sql = await getSql();
    await purgeExpiredChatMessages(sql);
    const room = await authorizedRoom(sql, context.userId, access.site.id, data.roomId);
    if (!room) throw new Error("Percakapan tidak ditemukan atau Anda tidak punya akses.");
    if (room.room_type === "dm" && mentionUserIds.length > 0) throw new Error("Mention hanya tersedia di ruang umum dan chat site.");

    const result = await withTransaction(async (tx) => {
      const currentRoom = await authorizedRoom(tx, context.userId, access.site.id, data.roomId);
      if (!currentRoom) throw new Error("Percakapan tidak ditemukan atau Anda tidak punya akses.");
      if (mentionUserIds.length) {
        const placeholders = mentionUserIds.map((_, index) => `$${index + 1}`).join(", ");
        const params: unknown[] = [...mentionUserIds];
        let eligibility: string;
        if (currentRoom.room_type === "general") {
          eligibility = `and (u.global_role is not null or exists (
            select 1 from user_sites ux join sites sx on sx.id = ux.site_id
            where ux.user_id = u.id and sx.aktif = true
          ))`;
        } else if (currentRoom.room_type === "site") {
          params.push(access.site.id);
          eligibility = `and (u.global_role in ('superadmin', 'viewer_all') or exists (
            select 1 from user_sites ux where ux.user_id = u.id and ux.site_id = $${params.length}
          ))`;
        } else {
          eligibility = "and false";
        }
        const validMentions = await tx.query<{ id: string }>(
          `select u.id from "user" u where u.id in (${placeholders}) and u.aktif = true ${eligibility}`,
          params,
        );
        if (validMentions.length !== mentionUserIds.length) throw new Error("Ada orang yang tidak bisa di-mention di percakapan ini.");
      }

      if (data.replyToId != null) {
        const replied = await tx<{ id: number }>`select id from chat_messages where id = ${data.replyToId} and room_id = ${data.roomId} and (expires_at is null or expires_at > now()) limit 1`;
        if (!replied.length) throw new Error("Pesan yang dibalas tidak tersedia di ruang ini.");
      }
      const messageId = await insertRetainedChatMessage(tx, {
        roomId: data.roomId,
        senderId: context.userId,
        body,
        roomType: currentRoom.room_type,
      });
      if (data.replyToId != null) await tx`update chat_messages set reply_to_id = ${data.replyToId} where id = ${messageId}`;
      if (mentionUserIds.length) {
        const values = mentionUserIds.map((_, index) => `($1, $${index + 2})`).join(", ");
        await tx.query(
          `insert into chat_message_mentions (message_id, user_id) values ${values} on conflict do nothing`,
          [messageId, ...mentionUserIds],
        );
      }

      if (currentRoom.room_type === "dm") {
        await tx`
          insert into chat_notifications (recipient_id, message_id, kind)
          select peer.user_id, ${messageId}, 'message'
          from chat_room_members peer
          join "user" u on u.id = peer.user_id and u.aktif = true
          where peer.room_id = ${data.roomId} and peer.user_id <> ${context.userId}
          on conflict (recipient_id, message_id) do nothing`;
      } else if (currentRoom.room_type === "general") {
        await tx`
          insert into chat_notifications (recipient_id, message_id, kind)
          select u.id, ${messageId}, 'message'
          from "user" u
          where u.aktif = true and u.id <> ${context.userId}
            and (u.global_role is not null or exists (
              select 1 from user_sites ux join sites sx on sx.id = ux.site_id
              where ux.user_id = u.id and sx.aktif = true
            ))
            and not exists (select 1 from chat_message_mentions mm where mm.message_id = ${messageId} and mm.user_id = u.id)
          on conflict (recipient_id, message_id) do nothing`;
      } else {
        await tx`
          insert into chat_notifications (recipient_id, message_id, kind)
          select u.id, ${messageId}, 'message'
          from "user" u
          where u.aktif = true and u.id <> ${context.userId}
            and (u.global_role in ('superadmin', 'viewer_all') or exists (
              select 1 from user_sites ux where ux.user_id = u.id and ux.site_id = ${access.site.id}
            ))
            and not exists (select 1 from chat_message_mentions mm where mm.message_id = ${messageId} and mm.user_id = u.id)
          on conflict (recipient_id, message_id) do nothing`;
      }
      if (mentionUserIds.length) {
        await tx`
          insert into chat_notifications (recipient_id, message_id, kind)
          select mm.user_id, mm.message_id, 'mention'
          from chat_message_mentions mm
          where mm.message_id = ${messageId} and mm.user_id <> ${context.userId}
          on conflict (recipient_id, message_id) do nothing`;
      }
      return { id: messageId };
    });
    return { ok: true as const, messageId: result.id };
  });

/** Unread total for the existing shell navigation; it never reports presence changes. */
export const getChatUnreadCount = createServerFn({ method: "GET" })
  .middleware([signedIn])
  .validator(z.object({ site: siteKode }))
  .handler(async ({ data, context }) => {
    const access = await requireSite(context.userId, data.site, "read");
    const sql = await getSql();
    const rows = await sql<{ count: number }>`
      select count(*)::int as count
      from chat_notifications n
      join chat_messages m on m.id = n.message_id
      join chat_rooms r on r.id = m.room_id
      where n.recipient_id = ${context.userId} and n.read_at is null
        and (m.expires_at is null or m.expires_at > now())
        and (
          r.room_type = 'general'
          or (r.room_type = 'site' and r.site_id = ${access.site.id})
          or (r.room_type = 'dm' and exists (
            select 1 from chat_room_members mine
            join chat_room_members peer_member on peer_member.room_id = mine.room_id and peer_member.user_id <> ${context.userId}
            join "user" peer on peer.id = peer_member.user_id and peer.aktif = true
            where mine.room_id = r.id and mine.user_id = ${context.userId}
              and (peer.global_role in ('superadmin', 'viewer_all') or exists (
                select 1 from user_sites peer_site where peer_site.user_id = peer.id and peer_site.site_id = ${access.site.id}
              ))
          ))
        )`;
    return {siteCode:access.site.kode,count: Number(rows[0]?.count ?? 0) };
  });

export const markChatRead = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(roomInput)
  .handler(async ({ data, context }) => {
    const access = await requireSite(context.userId, data.site, "read");
    const sql = await getSql();
    await purgeExpiredChatMessages(sql);
    const room = await authorizedRoom(sql, context.userId, access.site.id, data.roomId);
    if (!room) throw new Error("Percakapan tidak ditemukan atau Anda tidak punya akses.");
    await sql`
      update chat_notifications n set read_at = now()
      from chat_messages m
      where n.message_id = m.id and m.room_id = ${data.roomId}
        and n.recipient_id = ${context.userId} and n.read_at is null
        and (m.expires_at is null or m.expires_at > now())`;
    return { ok: true as const };
  });

const messageActionInput = roomInput.extend({ messageId: z.number().int().positive() });
const deleteMessageInput = messageActionInput.extend({ scope: z.enum(["mine", "all"]) });
const editMessageInput = messageActionInput.extend({ body: z.string().trim().min(1).max(2000) });
const reactionInput = messageActionInput.extend({ emoji: z.enum(["👍", "❤️", "👏", "✅", "😂"]) });

/** Individual message actions enforce access, ownership and room membership on the server. */
export const deleteChatMessage = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(deleteMessageInput)
  .handler(async ({ data, context }) => {
    const access = await requireSite(context.userId, data.site, "read");
    await withTransaction(async (tx) => {
      const room = await authorizedRoom(tx, context.userId, access.site.id, data.roomId);
      if (!room) throw new Error("Percakapan tidak ditemukan.");
      const rows = await tx<{ sender_id: string }>`
        select sender_id from chat_messages where id = ${data.messageId} and room_id = ${data.roomId}
          and (expires_at is null or expires_at > now()) for update`;
      if (!rows.length) throw new Error("Pesan sudah tidak tersedia.");
      if (data.scope === "all") {
        if (rows[0].sender_id !== context.userId && access.viewer.globalRole !== "superadmin") throw new Error("Hanya pengirim atau Superadmin yang dapat menghapus pesan untuk semua.");
        await tx`delete from chat_messages where id = ${data.messageId} and room_id = ${data.roomId}`;
      } else {
        await tx`insert into chat_message_hidden(message_id, user_id) values (${data.messageId}, ${context.userId}) on conflict do nothing`;
      }
    });
    return { ok: true as const };
  });

export const editChatMessage = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(editMessageInput)
  .handler(async ({ data, context }) => {
    const access = await requireSite(context.userId, data.site, "read");
    const sql = await getSql();
    const room = await authorizedRoom(sql, context.userId, access.site.id, data.roomId);
    if (!room) throw new Error("Percakapan tidak ditemukan.");
    const updated = await sql<{ id: number }>`
      update chat_messages set body = ${data.body}, edited_at = now()
      where id = ${data.messageId} and room_id = ${data.roomId}
        and sender_id = ${context.userId} and (expires_at is null or expires_at > now())
      returning id`;
    if (!updated.length) throw new Error("Hanya pesan sendiri yang dapat diedit.");
    return { ok: true as const };
  });

export const toggleChatReaction = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(reactionInput)
  .handler(async ({ data, context }) => {
    const access = await requireSite(context.userId, data.site, "read");
    await withTransaction(async (tx) => {
      const room = await authorizedRoom(tx, context.userId, access.site.id, data.roomId);
      if (!room) throw new Error("Percakapan tidak ditemukan.");
      const message = await tx<{ id: number }>`
        select id from chat_messages where id = ${data.messageId} and room_id = ${data.roomId}
          and (expires_at is null or expires_at > now()) limit 1`;
      if (!message.length) throw new Error("Pesan sudah tidak tersedia.");
      const deleted = await tx<{ user_id: string }>`
        delete from chat_message_reactions where message_id = ${data.messageId}
          and user_id = ${context.userId} and emoji = ${data.emoji} returning user_id`;
      if (!deleted.length) await tx`
        insert into chat_message_reactions (message_id, user_id, emoji)
        values (${data.messageId}, ${context.userId}, ${data.emoji}) on conflict do nothing`;
    });
    return { ok: true as const };
  });

export const setActivityLocationSharing = createServerFn({method:"POST"}).middleware([signedIn]).validator(z.object({share:z.boolean()})).handler(async ({data,context})=>{
 await withTransaction(async tx=>{await tx`update "user" set share_activity_location=${data.share} where id=${context.userId}`; if(!data.share) await tx`update chat_presence set city=null where user_id=${context.userId}`;});
 return {ok:true as const};
});
