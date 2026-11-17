# Pantau AC

Alat pantau umur pakai komponen AC alat berat. Dipakai di lapangan, di layar ponsel, untuk melihat apa yang harus disiapkan hari ini.

## Identitas

Kertas bengkel, bukan dashboard teknologi. Latar hangat, tinta gelap, satu aksen baja untuk menu dan aksi utama. Warna status hanya menandai kondisi nyata: aman, siapkan, segera, lewat jadwal.

## Palet

- Latar `#f3efe6`, kartu `#fffcf7`, garis `#e3d9cc`. Alasan: kertas kerja, bukan putih steril.
- Baja `#1b4f5c` dengan tinta `#f3f7f8`. Alasan: satu aksen untuk menu, tautan, dan tombol utama.
- Status: hijau, tembaga, kuning tua, merah. Alasan: empat kondisi dari aturan jadwal, bukan dekorasi.

## Huruf

IBM Plex Sans untuk teks. Alasan: terbaca di lapangan, karakter industri, bukan font bawaan model. IBM Plex Mono hanya untuk nomor unit dan angka HM, supaya angka tidak tertukar dengan teks.

## Radius dan jarak

Kontrol memakai `rounded-md`. Kartu memakai `rounded-xl`. Tidak ada bentuk pil. Target sentuh minimal 44px.

## Komponen

Dialog dan daftar pilih memakai Radix (sudah terpasang) supaya fokus dan Escape benar. Gaya tetap token Pantau AC, bukan tema netral shadcn. File `components.json` mencatat setup itu.


ENERGY 1 / RHYTHM 1 / MOTION 1. Halaman seragam karena pemakai memindai status, bukan karena template. Gerak hanya hover dan fokus.
