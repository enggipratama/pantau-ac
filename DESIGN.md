# Pantau AC

Alat pantau umur pakai komponen AC alat berat. Dipakai di lapangan, di layar ponsel, untuk melihat apa yang harus disiapkan hari ini.

## Identitas

Kertas bengkel, bukan dashboard teknologi. Latar hangat, tinta gelap, satu aksen baja untuk menu dan aksi utama. Warna status hanya menandai kondisi nyata: aman, siapkan, segera, lewat jadwal.

## Palet

- Latar `#f3efe6`, kartu `#fffcf7`, garis `#e3d9cc`. Alasan: kertas kerja, bukan putih steril. Garis kontrol isian `#8a7d6c` supaya kotak isian terlihat (kontras minimal 3:1).
- Baja `#1b4f5c` dengan tinta `#f3f7f8`. Alasan: satu aksen untuk menu, tautan, dan tombol utama.
- Status: empat kondisi dari aturan jadwal, bukan dekorasi. Isian grafik naik dari terang ke gelap: Aman `#a9d6bb`, Siapkan `#d99a1c`, Segera `#a8370a` (plus arsir), Lewat `#3f0b0b`. Alasan: tetap terbedakan saat buta warna. Badge dan legenda selalu memakai ikon dan teks, teks tetap AA.

## Huruf

IBM Plex Sans untuk teks. Alasan: terbaca di lapangan, karakter industri, bukan font bawaan model. IBM Plex Mono hanya untuk nomor unit dan angka HM, supaya angka tidak tertukar dengan teks.

## Radius dan jarak

Kontrol memakai `rounded-md`. Kartu memakai `rounded-xl`. Tidak ada bentuk pil. Target sentuh minimal 44px.

## Navigasi

Layar lebar (≥1024px): menu penuh di header. Di bawah itu: tombol menu (hamburger) di header membuka laci dari kanan berisi semua halaman plus Masuk admin/Keluar. Tidak ada menu yang terpotong.

## Tabel dan detail

Tabel data memakai kotak gulir berbatas: judul kolom dan kolom pertama (unit/komponen) tetap terlihat saat digulir, baris berselang warna, jumlah baris selalu tampil, daftar panjang memakai Tampilkan lagi. Kotak cari menempel di bawah header. Di HP tabel lebar menjadi kartu ringkas. Detail tambahan dibuka di dialog (layar lebar) atau lembar bawah (HP), bukan kartu yang memanjang.

## Komponen

Dialog dan daftar pilih memakai Radix (sudah terpasang) supaya fokus dan Escape benar. Gaya tetap token Pantau AC, bukan tema netral shadcn. File `components.json` mencatat setup itu.


ENERGY 1 / RHYTHM 1 / MOTION 1. Halaman seragam karena pemakai memindai status, bukan karena template. Gerak hanya hover dan fokus.
