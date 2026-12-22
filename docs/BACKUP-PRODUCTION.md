# Backup Production MEKTEK — Neon Free + GitHub Actions

## Arsitektur

- Sumber: PostgreSQL 18 di branch Neon `main` (Production).
- Eksekusi: workflow privat `.github/workflows/production-database-backup.yml` di default branch `main`.
- Jadwal: cron `0 19 * * *` UTC = 02.00 WIB setiap hari (GitHub Actions dapat terlambat atau melewatkan jadwal saat antrean ramai).
- File: `pg_dump -Fc` custom-format yang diverifikasi dengan `pg_restore --list`, lalu dienkripsi menggunakan OpenSSL AES-256-CBC + PBKDF2 (300.000 iterasi). Setelah enkripsi, workflow mendekripsi salinan sementara dan memeriksa kembali `pg_restore --list` sebelum artifact disimpan.
- Penyimpanan: **GitHub Actions artifacts di repository private**, bukan dalam Neon. Retensi **30 hari**; jangan mengandalkan artifacts ini untuk arsip bulanan atau jangka panjang.
- Tidak ada operasi tulis atau restore ke Production saat proses backup.
- Setelah artifact terenkripsi tersimpan, dump yang sama di-restore ke database cadangan **Prisma Postgres** (sinkron harian Neon → Prisma, bukan realtime). Target wajib host `*.db.prisma.io`; workflow menolak target lain dan menolak target yang sama dengan sumber. Tanpa secret sinkron, langkah ini dilewati dengan peringatan dan backup tetap berhasil.
- Halaman Pengaturan → Backup menampilkan indikator status database utama dan cadangan (Online/Offline/Belum terhubung), database yang sedang dipakai, beserta sinkron terakhir. Di production, kegagalan koneksi/quota Neon membuat aplikasi (data + auth) otomatis pindah ke Prisma; hanya query baca yang diulang, tulisan gagal tidak diulang. Setelah ada tulisan di Prisma, aplikasi tetap di Prisma dan sinkron harian dilewati sampai rekonsiliasi manual ke Neon dan baris `_failover_state` di Prisma dihapus administrator.
- Jika secrets tidak tersedia, jadwal backup sekarang **gagal secara jelas**, bukan berstatus sukses tanpa menghasilkan cadangan.
- Pemeriksaan dekripsi dan daftar arsip belum menggantikan *restore drill* ke database terpisah. Eksekusi otomatis harian perlu diperiksa setelah jadwal berikutnya.
- Snapshot native sebelum rilis `pre-main-release-2026-11-19` tetap di Neon dan **tidak dihapus**.

## Persiapan administrator — WAJIB sebelum workflow bisa berhasil

Di GitHub → repository `enggipratama/pantau-ac` → Settings → Secrets and variables → Actions → New repository secret:

1. `NEON_BACKUP_DATABASE_URL`: connection string Neon **Production `main`**, database `neondb`, dengan TLS `sslmode=require`. Gunakan unpooled/direct host; jika memungkinkan buat role khusus yang memiliki izin SELECT untuk kebutuhan backup. **Jangan gunakan connection string branch Preview**.
2. `PRISMA_SYNC_DATABASE_URL`: connection string Prisma Postgres cadangan (Singapore). Selama belum dibuat, workflow memakai secret lama `TEMP_RESTORE_DATABASE_URL` bila ada.
3. `BACKUP_ENCRYPTION_PASSWORD`: password acak yang panjang, unik, disimpan juga di password manager yang terpisah dari GitHub. Kehilangan password ini membuat file backup tidak dapat dipulihkan.

**Jangan** mengisi kedua nilai di kode, file `.env` yang di-commit, issue GitHub, chat, atau log.

Setelah secrets ada, buka GitHub → Actions → **Encrypted Production Database Backup** → Run workflow → branch `main`. Pastikan hasil workflow **Success** dan unduh arsip dari bagian **Artifacts**. Setelah berhasil uji restore ke database baru, workflow terjadwal dapat dianggap tervalidasi.

## Pemulihan (selalu ke database pengujian kosong)

Unduh artifact `.dump.enc` dari run GitHub Actions, dan ekstrak ke komputer aman dengan PostgreSQL 18 terinstal. Contoh:

```bash
# Baca password secara interaktif tanpa mencetaknya
read -rsp "Password enkripsi backup: " BACKUP_ENCRYPTION_PASSWORD
echo
export BACKUP_ENCRYPTION_PASSWORD

openssl enc -d -aes-256-cbc -pbkdf2 -iter 300000 \
  -in mektek-production-YYYYMMDDTHHMMSSZ.dump.enc \
  -out mektek-restored.dump \
  -pass env:BACKUP_ENCRYPTION_PASSWORD

# Pastikan file arsip terbaca
pg_restore --list mektek-restored.dump > /dev/null

# Buat DATABASE BARU/KOSONG untuk uji restore; JANGAN arahkan ke Production.
# Ganti URI di bawah dengan URI database restore khusus.
pg_restore --dbname="${RESTORE_TEST_DATABASE_URL:?Wajib URI database pengujian}" \
  --no-owner --no-acl --exit-on-error mektek-restored.dump

# Bersihkan file plaintext dari disk setelah pengujian
rm -f mektek-restored.dump
unset BACKUP_ENCRYPTION_PASSWORD
```

Pastikan tabel inti dan sampel data ada pada database pengujian. **Jangan mengubah `DATABASE_URL` Production atau menjalankan `pg_restore --clean` pada database aktif.**

## Keterbatasan dan perbaikan selanjutnya

- Artifact retention 30 hari dan kapasitas GitHub Actions mengikuti kuota akun. Set alarm bila workflow gagal; GitHub scheduled workflow tidak menjamin eksekusi persis pukul 02.00 WIB.
- Repo private membatasi akses file backup, tetapi seluruh pengelola repository dengan akses Actions mungkin dapat mengunduhnya. Encryption password harus dijaga.
- Untuk retensi 30–90 hari dan cadangan terpisah dari GitHub, gunakan private object storage (Vercel Blob Private atau S3/R2) sebagai tahap berikutnya, dan lakukan restore drill berkala.
- Workflow lama Vercel Cron snapshot Neon telah dinonaktifkan; menu Backup pada situs mengarah ke GitHub Actions. Tidak ada snapshot native yang dibuat oleh workflow ini.
