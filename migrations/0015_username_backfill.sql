-- Older users receive a temporary unique handle so Chat never falls back to full legal names.
-- Users can change this from Edit Profil, superadmins from User & Akses.
update "user"
set username = left(
  'u_' || coalesce(nullif(regexp_replace(lower(split_part(email, '@', 1)), '[^a-z0-9_]', '', 'g'), ''), 'user'),
  18
) || '_' || substr(md5(id), 1, 8)
where username is null;
