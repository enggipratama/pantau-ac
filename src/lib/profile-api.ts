import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { signedIn } from "@/lib/app-auth";
import { getSql } from "@/lib/db";

const username = z.string().trim().toLowerCase().regex(/^[a-z][a-z0-9_]{2,29}$/, "Username harus 3–30 karakter, diawali huruf, hanya huruf/angka/underscore.");
const photo = z.string().max(120_000).regex(/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/, "Foto profil harus PNG.").nullable();

export const getOwnProfile = createServerFn({ method: "GET" })
  .middleware([signedIn])
  .handler(async ({ context }) => {
    const sql = await getSql();
    const rows = await sql<{ name: string; username: string | null; email: string; image: string | null }>`
      select name, username, email, image from "user" where id = ${context.userId} and aktif = true`;
    if (!rows.length) throw new Error("Akun tidak tersedia.");
    return rows[0];
  });

/** Self-service fields only. No role, site grants, login email or password changes. */
export const updateOwnProfile = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.object({ name: z.string().trim().min(1).max(80), username, image: photo }))
  .handler(async ({ data, context }) => {
    const sql = await getSql();
    const conflict = await sql`select id from "user" where lower(username) = ${data.username} and id <> ${context.userId} limit 1`;
    if (conflict.length) return { ok: false as const, message: "Username sudah digunakan." };
    try {
      const changed = await sql`
        update "user" set name = ${data.name}, username = ${data.username}, image = ${data.image},
          "updatedAt" = now()
        where id = ${context.userId} and aktif = true returning id`;
      if (!changed.length) return { ok: false as const, message: "Akun tidak aktif." };
      return { ok: true as const };
    } catch (error) {
      if ((error as { code?: string }).code === "23505") return { ok: false as const, message: "Username sudah digunakan." };
      throw error;
    }
  });
