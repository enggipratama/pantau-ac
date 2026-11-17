# Pantau AC

Web pengganti workbook `MONITORING_AC_v6.xlsx`: umur pakai komponen AC alat berat,
jadwal ganti, HM terakhir per unit, dan dashboard. Rumus status/plan/sisa HM sama
dengan Excel v6 (dicek oleh `src/lib/engine.test.ts`).

## Peran (role)

| Peran | Siapa | Boleh |
| --- | --- | --- |
| **Tamu** | siapa saja, tanpa login | lihat Hari ini, Daftar, HM, Tren, halaman unit, Master (lihat saja), Panduan; unduh Excel |
| **Admin** | login + diizinkan (lihat di bawah) | semua yang di atas + Catat, ubah/hapus catatan, impor Excel, ubah data master, ganti logo |

- Server function baca (`getSnapshot`, `getRole`, `getSignUpStatus`) publik.
- Semua server function yang mengubah data memakai middleware `adminAuth`
  (`src/lib/app-auth.ts`): belum login → "Unauthorized", login tapi bukan admin →
  "Forbidden". Penjagaan ada di server; tombol di UI hanya disembunyikan.
- Tamu melihat tautan **Masuk sebagai admin** di menu; admin melihat **Keluar**.
- Akun yang login tapi bukan admin diarahkan ke pesan "Akun ini bukan admin".

## Siapa admin

Masuk hanya dengan email + kata sandi (Better Auth). Tidak ada pendaftaran publik
(`src/lib/access.server.ts`, aturan murni di `src/lib/access-rules.ts`):

1. **`ALLOWED_EMAILS` diisi** (disarankan saat deploy): daftar email dipisah koma
   atau spasi. Hanya email itu yang bisa mendaftar dan menjadi admin. Tambah admin
   = tambah email lalu redeploy; hapus email = hak admin langsung hilang.
2. **`ALLOWED_EMAILS` kosong**: akun email+kata sandi **pertama** yang dibuat menjadi
   pemilik dan satu-satunya admin. Setelah itu pendaftaran tertutup
   (`POST /api/auth/sign-up/email` dijawab 403 `SIGN_UP_CLOSED`).

Catatan: di mode 1, siapa pun yang tahu email yang diizinkan bisa mendaftar lebih
dulu dengan email itu. Segera buat akun untuk setiap email yang diizinkan setelah
deploy.

## Environment variable (nama saja)

| Nama | Keterangan |
| --- | --- |
| `ALLOWED_EMAILS` | opsional, daftar email yang boleh masuk |
| `DATABASE_URL` | Postgres (Neon). Tanpa ini dipakai PGLite lokal |
| `BETTER_AUTH_SECRET` | rahasia sesi (diisi platform saat deploy) |
| `BETTER_AUTH_URL` | URL publik aplikasi (diisi platform saat deploy) |
| `GROK_AUTH_*` | hanya di platform Grok App Builder. Di Vercel biasa tidak perlu: login email + kata sandi saja, rute OAuth broker dimatikan |
| `PGLITE_DATA_DIR` | opsional, lokasi database PGLite lokal (tes/smoke) |
| `SUPER_ADMIN_EMAILS` | opsional, daftar email (dipisah koma) yang boleh mendaftar sendiri sebagai akun pertama/super admin di DB kosong. Kosong/tidak di-set = pendaftaran mandiri tertutup total |
| `E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD` | hanya untuk `npm run test:e2e` lokal (server dijalankan dengan `SUPER_ADMIN_EMAILS` berisi email ini) |

Jangan membuat file `.env` di repo.

## Data

- Migrasi di `migrations/*.sql` dijalankan otomatis (PGLite saat dev, `npm run build`
  saat deploy). `0001_auth.sql` adalah salinan persis `migrations/auth/0001_auth.sql`.
- `0006_events_unique.sql` membuang duplikat lalu memasang indeks unik
  `(cn_unit, tanggal, jenis, komponen)`.
- Simpan catatan, ubah catatan, dan impor Excel berjalan dalam satu transaksi.
  Impor bersifat semua-atau-tidak-sama-sekali: satu baris salah = tidak ada yang masuk.
- Excel (SheetJS 0.20.3 dari cdn.sheetjs.com) hanya dimuat saat unduh/impor.

## Perintah

```sh
npm ci
npm run typecheck
npm run lint
npm test          # tes template + tes aplikasi (npm run test:app)
# uji peran langsung ke server yang jalan (database sementara):
#   SUPER_ADMIN_EMAILS=<email e2e> PGLITE_DATA_DIR=/tmp/pantau-e2e npm run dev
#   E2E_ADMIN_EMAIL=... E2E_ADMIN_PASSWORD=... npm run test:e2e
npm run build
npm run dev       # http://localhost:8080
```
