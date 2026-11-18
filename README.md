# Pantau AC / MEKTEK — Monitoring Komponen AC

Aplikasi monitoring umur pakai komponen AC alat berat, riwayat penggantian, HM, pengingat jadwal, Master, Tren, dan Chat. Nama, logo, warna aksen, serta footer yang tampil berasal dari **Pengaturan > Website**, bukan judul repository. Perhitungan status dan jadwal merujuk workbook `MONITORING_AC_v6.xlsx`, dengan tes paritas pada `src/lib/engine.test.ts`.

## Akses pengguna yang berlaku sekarang

**Seluruh halaman aplikasi memerlukan akun aktif yang sudah login**. `/_app` mengarahkan pengunjung tanpa sesi ke `/login`. Login memakai Better Auth (email/password); akses data di server selalu diperiksa untuk site yang diminta, bukan sekadar disembunyikan di UI.

| Peran | Akses |
| --- | --- |
| **Super admin** | Pengaturan, akun, seluruh site, serta baca/tulis data site sesuai kebijakan `site-rules.ts` |
| **Admin site** | Baca/tulis data untuk site yang diizinkan |
| **Viewer** | Baca saja pada site yang diizinkan |
| **Viewer semua site** | Baca saja pada semua site dan tampilan lintas site |

Role sebenarnya diverifikasi lewat `requireSite`, `requireSuperAdmin`, `requireCompare`, atau `requireViewer` di server. Jangan memakai dokumentasi lama mengenai tamu publik, `adminAuth`, atau `ALLOWED_EMAILS`: aturan itu tidak digunakan lagi.

## Pembuatan akun

- Akun selanjutnya dibuat oleh **super admin** melalui Pengaturan.
- Pendaftaran mandiri hanya tersedia ketika database belum memiliki pengguna **dan** email terdaftar di `SUPER_ADMIN_EMAILS`; jika tidak, tertutup.
- Akun nonaktif dan akun yang wajib mengganti sandi diblokir oleh pemeriksaan server.
- Pengaturan dan reset sandi sementara dijelaskan lebih lanjut dalam `docs/MULTISITE.md`.

## Environment (jangan menaruh nilainya di Git)

| Variabel | Kegunaan |
| --- | --- |
| `DATABASE_URL` | Postgres untuk aplikasi terdeploy. Tanpa ini, pengembangan lokal memakai PGLite |
| `BETTER_AUTH_SECRET` | Rahasia penandatanganan sesi, harus aman dan stabil per lingkungan |
| `BETTER_AUTH_URL` | Origin autentikasi yang tepat untuk tiap domain/lingkungan |
| `SUPER_ADMIN_EMAILS` | Daftar email yang boleh mendaftar sebagai akun pertama saat DB kosong |
| `PGLITE_DATA_DIR` | Lokasi PGLite lokal saat pengujian |
| `RESEND_API_KEY` dan `EMAIL_FROM` | Opsional: pengiriman email reset kata sandi |
| `E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD` | Kredensial pengujian E2E lokal, bukan data production |

**Penting:** `npm run build` menjalankan `npm run db:migrate` setelah build. Jangan menautkan Preview ke database production tanpa tinjauan karena build preview dapat mengeksekusi migrasi. Gunakan database development/preview tersendiri dan backup sebelum operasi migrasi data.

## Multi-site dan data

- Site aktif disimpan sebagai preferensi cookie `pac_site`, tetapi hak akses selalu divalidasi ulang di server.
- Server menggunakan `sites.id` yang terverifikasi untuk membatasi query.
- Simpan/ubah/hapus dan impor Excel memiliki validasi serta transaksi.
- Informasi Chat mempunyai ruang umum, ruang per site, dan pesan langsung; chat dan peringatan operasional adalah dua fitur yang berbeda.
- Aturan status HM/plan/sisa HM ditentukan di `src/lib/engine.ts` dan `src/lib/part-display.ts`.

## Jalankan pemeriksaan kualitas

```bash
npm ci
npm run typecheck
npm run lint
node scripts/check-site-scope.mjs
npm test
npm run build:dev
```

`npm run build:dev` membuat bundle tanpa migrasi database. `npm run test:e2e` memerlukan server berjalan dan database tes terisolasi; bukan bagian dari CI standar saat ini. `npm run build` berbeda karena **menjalankan migrasi database**.

## Branch dan deployment

- `main`: versi production.
- `development`: integrasi dan pengujian, domain `https://dev.mektek.site`.
- Branch fitur/audit: dibuat dari `development`, diuji melalui PR sebelum di-merge kembali.
- `.github/workflows/quality-audit.yml`: TypeScript, ESLint, tes autentikasi, tes aplikasi, bundle Vite, serta pemeriksaan pembatasan query per site.

Catatan audit terperinci: `docs/AUDIT-2026-11-18.md`.
