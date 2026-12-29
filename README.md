# MEKTEK — Monitoring Komponen AC

Sistem monitoring maintenance AC alat berat untuk PT MEKTEK Tanjung Lestari. Pantau umur pakai part, Hour Meter (HM), jadwal penggantian, backlog kebutuhan part dan riwayat pekerjaan dalam satu aplikasi multi-site.

![React](https://img.shields.io/badge/React-19-07515c) ![TypeScript](https://img.shields.io/badge/TypeScript-5-07515c) ![PostgreSQL](https://img.shields.io/badge/Database-PostgreSQL-07515c) ![Vercel](https://img.shields.io/badge/Deploy-Vercel-172b3b)

**[Production](https://mektek.site)** · **[Development](https://dev.mektek.site)** · [Panduan desain](DESIGN.md)

> Aplikasi internal. Akun aktif dan izin site diperlukan untuk mengakses data.

## Preview antarmuka

![Ilustrasi dashboard desktop MEKTEK](docs/images/dashboard-preview.svg)

<img src="docs/images/mobile-preview.svg" alt="Ilustrasi monitoring part pada mobile" width="320">

*Ilustrasi dokumentasi berdasarkan palet dan komponen aplikasi. Angka dan unit merupakan contoh; bukan screenshot live atau data produksi.*

## Fitur aplikasi

| Menu | Fitur |
| --- | --- |
| Hari ini | Ringkasan KPI, status part, tindak lanjut, jadwal terdekat, catatan yang perlu diperiksa dan aktivitas terbaru. |
| Catat | Input penggantian beberapa part, tanggal, HM, mekanik dan kerusakan; update HM; pencarian dan koreksi riwayat. |
| Daftar Part | Monitoring part terpasang, aktual/estimasi HM, sisa HM, SPO, status dan jadwal; filter part, section, status; tampilan kartu atau daftar; pengaturan ambang plan per site. |
| Backlog Part | Kebutuhan part per unit, prioritas, jumlah kebutuhan/penerimaan, PIC, request, PO, ETA, target pekerjaan, status pengadaan dan pekerjaan, bukti penggantian, riwayat progres dan pembatalan penyelesaian. |
| Tren | Statistik penggantian menurut bulan/tahun, ranking part, grafik jumlah dan rata-rata, filter part dan tren pencatatan HM. |
| HM | HM terakhir setiap unit, status kelengkapan/pembaruan, pencarian, pengurutan dan detail HM. |
| Detail unit | Informasi unit, part terpasang, kondisi dan riwayat terkait. |
| Data Master | Unit, part, kerusakan dan kategori; ekspor/impor Excel dengan review sebelum penyimpanan. |
| Chat | Ruang umum, ruang site, pesan langsung, pencarian, mention, balasan, reaksi, status online dan notifikasi pesan. |
| Semua site | Ringkasan dan perbandingan indikator monitoring lintas site sesuai hak akses. |
| Panduan | Penjelasan penggunaan dan perhitungan monitoring. |
| Pengaturan | User dan akses, site, branding, backup PostgreSQL dan pengelolaan sistem. |

### Fitur pendukung

- Pencarian global unit dan part pada site aktif.
- Notifikasi operasional untuk part yang memerlukan tindakan dan pemeriksaan data.
- Profil, username, avatar, perubahan dan reset kata sandi.
- Tampilan responsif desktop, tablet dan mobile; komponen UI konsisten dengan token warna aplikasi.
- Export/import Excel pada modul yang mendukungnya, validasi data dan transaksi server.
- Branding dinamis: nama, logo, aksen warna, footer dan identitas aplikasi terpasang.

## Alur maintenance

```mermaid
flowchart LR
    A[Data Master] --> B[Catat penggantian / HM]
    B --> C[Mesin monitoring]
    C --> D[Daftar Part]
    C --> E[Hari ini dan Tren]
    D --> F[Backlog kebutuhan]
    F --> G[Pengadaan dan pekerjaan]
    G --> H[Bukti penggantian]
    H --> B
```

### Status monitoring

| Status | Arti |
| --- | --- |
| Aman | Belum memasuki ambang persiapan. |
| Siapkan | Masuk periode persiapan part. |
| Segera | Mendekati jadwal penggantian. |
| Lewat jadwal | Melewati batas jadwal. |

Ambang persiapan dapat disesuaikan per site. Perhitungan status, lifetime dan jadwal mengacu pada mesin monitoring yang merujuk workbook `MONITORING_AC_v6.xlsx`; tes paritas berada di `src/lib/engine.test.ts`.

### Alur backlog

Kebutuhan part → pengadaan → pekerjaan → bukti penggantian → selesai dan tersimpan dalam riwayat.

Jika penyelesaian salah, admin dapat membatalkan penyelesaian untuk membuka kembali backlog dan melepaskan hubungan bukti, tanpa menghapus riwayat progres. Catatan penggantian yang masih menjadi bukti backlog dilindungi dari penghapusan.

## Hak akses

| Role | Hak akses |
| --- | --- |
| Super admin | Pengaturan, akun, seluruh site, baca/tulis sesuai kebijakan site. |
| Admin site | Baca/tulis pada site yang diizinkan. |
| Viewer | Baca saja pada site yang diizinkan. |
| Viewer semua site | Baca saja seluruh site dan perbandingan lintas site. |

Seluruh halaman aplikasi membutuhkan login Better Auth. Otorisasi site diverifikasi di server melalui `requireSite`, `requireSuperAdmin`, `requireCompare` atau `requireViewer`. Site aktif disimpan dalam cookie `pac_site`, bukan sebagai bukti otorisasi.

Akun dibuat oleh super admin. Pendaftaran mandiri hanya tersedia saat database belum memiliki pengguna dan email termasuk `SUPER_ADMIN_EMAILS`. Akun nonaktif dan akun yang wajib mengganti sandi dibatasi oleh server. Lihat [dokumentasi multi-site](docs/MULTISITE.md).

## Teknologi

| Lapisan | Teknologi |
| --- | --- |
| Frontend | React 19, TypeScript, Tailwind CSS 4, shadcn/ui, Base UI, Lucide |
| Routing & server | TanStack Start, TanStack Router, Vite, Nitro |
| Data & tabel | TanStack Query, TanStack Table |
| Grafik | Recharts |
| Database | PostgreSQL / Neon; PGLite untuk lokal |
| Autentikasi | Better Auth |
| Validasi & Excel | Zod, SheetJS |
| Deployment & CI | Vercel, GitHub Actions |

## Struktur proyek

```text
src/
  components/        Komponen aplikasi dan UI
  lib/               Engine, API, auth, aturan site, validasi
  routes/            Halaman dan endpoint
  styles.css         Token desain
scripts/             Migrasi, pengujian dan utilitas
docs/                Dokumentasi teknis dan ilustrasi
.github/workflows/   Pemeriksaan kualitas dan otomasi
```

## Pengembangan lokal

Gunakan Node.js yang mendukung experimental strip types (Node 22+ direkomendasikan) dan npm.

```bash
npm ci
npm run dev
```

Buka http://localhost:8080. Konfigurasikan environment lokal sebelum membuat akun pertama.

| Environment | Kegunaan |
| --- | --- |
| DATABASE_URL | PostgreSQL; jika kosong, pengembangan lokal menggunakan PGLite. |
| BETTER_AUTH_SECRET | Rahasia sesi yang aman dan stabil. |
| BETTER_AUTH_URL | Origin autentikasi sesuai lingkungan. |
| SUPER_ADMIN_EMAILS | Email yang diizinkan membuat akun pertama. |
| PGLITE_DATA_DIR | Lokasi data PGLite lokal. |
| RESEND_API_KEY, EMAIL_FROM | Opsional, email reset sandi. |
| E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD | Kredensial khusus pengujian lokal. |

Jangan menyimpan nilai rahasia di Git. Gunakan database terpisah untuk development dan production.

## Pemeriksaan kualitas

```bash
npm run typecheck
npm run lint
node scripts/check-site-scope.mjs
npm test
npm run build:dev
```

`npm run test:e2e` membutuhkan server berjalan dan database tes terisolasi. Workflow `.github/workflows/quality-audit.yml` menjalankan pemeriksaan kualitas aplikasi.

**Perhatian:** `npm run build` juga menjalankan migrasi database. Gunakan `npm run build:dev` untuk build tanpa migrasi. Jangan menghubungkan preview ke database production tanpa tinjauan dan backup.

## Branch dan deployment

| Branch | Lingkungan |
| --- | --- |
| main | Production — https://mektek.site |
| development | Pengembangan dan pengujian — https://dev.mektek.site |

Perubahan diuji di development sebelum digabungkan ke main melalui pull request.

## Dokumentasi

- [Design system](DESIGN.md)
- [Multi-site dan autentikasi](docs/MULTISITE.md)
- [Catatan audit](docs/AUDIT-2026-11-18.md)

---

MEKTEK · Monitoring Komponen AC · PT MEKTEK Tanjung Lestari

### Isolated synthetic test data (not production)
Run `node scripts/create-synthetic-demo.mjs` to create a **new** temporary PGlite directory
and print its path. The script never connects to DATABASE_URL, never uses an existing
database, and excludes historical workbook seed rows in the fresh local fixture.
It creates two fictional sites, example part statuses, the same demo CN at both sites,
and different backlog markers. Run the app with `PGLITE_DATA_DIR` pointing to that
new directory, no DATABASE_URL, and a test-only auth secret/account allowlist.
Never copy production rows, credentials, backup tokens, or user identities into Preview.

Deployment checklist: Vercel development must point to its own database;
production standby credentials and workflow token must target Production only.
The application also rejects production-backup/restore operations outside Production
and production workflows refuse non-main branches. This does not rewrite existing
development or production data. Prepare a new synthetic copy and separately approve
any replacement of an existing test dataset. Preserve the original user's records.
