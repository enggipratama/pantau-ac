# Multi-site, peran, Pengaturan — catatan rilis

Branch `multisite`. Rencana awal: `PLAN_MULTISITE_PANTAU_AC.md` (di luar repo), disesuaikan dengan jawaban Haru.

## Keputusan desain

| Hal | Pilihan | Alasan |
| --- | --- | --- |
| Peran | Tepat 3: **Lihat saja** (`user_sites.role='viewer'`, per site) atau **Semua site (lihat saja)** (`"user".global_role='viewer_all'`), **Admin site** (`user_sites.role='admin'`), **Super admin** (`global_role='superadmin'`) | Tidak ada Operator/Supervisor/Admin master. `viewer_all` disimpan di user (bukan baris site NULL), jadi site baru langsung terbaca tanpa grant ulang. |
| Site aktif | Cookie `pac_site` (hanya preferensi) | Setiap server function menerima kode site dan memanggil `requireSite(userId, kode, "read"\|"write")`; query memakai `site.id` hasil cek, tidak pernah dari input. Tanpa prefix URL `/s/$kode` supaya rute tidak dibongkar. |
| Akses ditolak | HTTP **403** + error `Forbidden` (situs lain, peran baca saja menulis, non-super-admin ke Pengaturan); 401 `Unauthorized` saat belum masuk | Pesan sama untuk site tidak ada/nonaktif/tanpa akses (tidak membocorkan daftar site). |
| Akun | Hanya super admin yang membuat akun; sign-up hanya untuk akun pertama (DB kosong) **dan** hanya untuk email di `SUPER_ADMIN_EMAILS` (koma, tanpa beda huruf besar/kecil; kosong = tertutup total). Google/X dicocokkan lewat email ke akun yang sudah dibuat; email tak terdaftar ditolak (`SIGN_UP_CLOSED`) | Better Auth `databaseHooks`; tanpa plugin admin/organization (tidak ada endpoint admin HTTP tambahan). |
| Kata sandi | Reset sementara (16 karakter, tampil sekali, wajib ganti saat masuk) selalu ada; reset lewat email hanya muncul bila `RESEND_API_KEY` + `EMAIL_FROM` diisi | Sesi dicabut saat reset. Batas login: 5/menit per IP (tabel `rateLimit`). |
| Branding | Satu sumber: `app_settings` (`brand.*`) + `app_assets` (logo/favicon bytea, URL ber-hash) | Berlaku langsung tanpa deploy: login, reset/ganti sandi, header, nav HP, judul tab, meta, favicon, manifest dinamis `/api/brand/manifest`, footer, email reset, halaman 403/404. |
| Log aktivitas | `audit_log`, retensi 365 hari (dipangkas saat Log dibuka) | |
| Migrasi | Expand/contract: `0007_multisite.sql` otomatis; `migrations/contract/0008_multisite_contract.sql` manual di deploy berikutnya | Deploy lama tetap jalan selama build (site_id punya DEFAULT sementara). |

## Uji

- `npm test`: unit + PGLite (data per site, impor site B tidak mengubah SIS Maco, FK lintas site ditolak), aturan peran, guard tiap server function, `scripts/check-site-scope.mjs` (query tabel data wajib `site_id`).
- `npm run test:e2e` (DB lokal kosong): semua halaman ke /login saat belum masuk; 403 lintas site; viewer & viewer_all tidak bisa menulis; site baru langsung terlihat oleh viewer_all; Pengaturan 403; cabut akses langsung berlaku; super admin terakhir tidak bisa diturunkan; Hapus site (hanya super admin, kode harus persis, site terakhir ditolak, data site lain utuh); reset sementara memaksa ganti sandi; paksa logout; 429 pada percobaan login ke-6.
- `scripts/multisite-migration-check.ts`: latihan migrasi di Postgres sungguhan (bukan Neon/produksi) dengan ekspor data baca-saja.

## Sebelum deploy produksi

1. Haru membuat snapshot/branch Neon produksi (titik pulih).
2. Hapus `DATABASE_URL` dari target **Preview** di Vercel (sekarang Preview memakai DB produksi; push branch apa pun akan menjalankan migrasi ke produksi).
3. (Opsional) Isi `RESEND_API_KEY` dan `EMAIL_FROM` setelah domain pengirim terverifikasi.
4. Deploy dengan persetujuan; cek KPI SIS Maco 214/49/47/8 dan "jatuh tempo sebulan" 55.
5. Setelah deploy READY dan deploy lama tidak melayani lagi: pindahkan `0008` ke `migrations/` di deploy berikutnya.
6. Rollback darurat (hanya selama satu site): `migrations/rollback/0007_down.sql` dalam satu transaksi, atau pulihkan snapshot Neon.

## Hapus site

Pengaturan > Site > Ubah > **Hapus site** (khusus super admin, dicek di server = 403 untuk peran lain).
Harus mengetik kode site persis; server mengecek ulang. Satu transaksi: riwayat (events), unit, komponen,
kerusakan, kategori, akses user, lalu site. Site terakhir tidak bisa dihapus. `audit_log` tidak ikut
terhapus (site_id-nya jadi NULL) dan dapat satu entri `hapus` berisi jumlah baris. Tabel baru yang punya
`site_id` tapi belum dikenal `src/lib/site-admin.ts` membuat hapus ditolak (fail closed).
Cookie site aktif yang menunjuk site terhapus dibersihkan; user diarahkan ke site pertama yang tersisa.

## Ubah kode site

Super admin boleh mengubah kode site walau sudah ada data: semua data menunjuk `sites.id`, bukan kode
(dicek: user_sites, data, branding, cookie). Validasi tetap: huruf kecil/angka/-, unik antar site
(pesan "Kode site "x" sudah dipakai …"). Log: "Ubah site … (kode lama → baru)". `audit_log.entitas_id`
lama sengaja tidak diubah (riwayat). Cookie site aktif yang masih kode lama: super admin yang mengubah
ikut dipindah; user lain jatuh ke site pertama yang bisa diakses tanpa error.

## Ubah email & Hapus user (Pengaturan > User & akses, khusus super admin)

- **Ubah email**: format dicek, unik (tanpa beda huruf besar/kecil). `user.email` diganti,
  `emailVerified` = false, semua sesi dan link reset user itu dicabut. Baris `account` Google/X
  **dilepas** (Better Auth mencocokkan akun sosial lewat id provider, bukan email, jadi tanpa ini
  Google/X lama tetap bisa masuk). Login Google/X berikutnya dengan email baru tertaut lagi otomatis;
  kata sandi (akun `credential`) tetap. Log: "Ubah email lama → baru".
- **Hapus user**: ketik email user; tidak bisa hapus diri sendiri atau super admin aktif terakhir.
  Satu transaksi: sesi, akun login, akses site, link reset, lalu user. Riwayat aman tanpa migrasi:
  `audit_log.user_id` → NULL (FK `on delete set null`) tapi `user_email` tetap; `user_sites.granted_by`
  → NULL; tabel data tidak punya kolom user. Log: "Hapus user Nama <email>".
