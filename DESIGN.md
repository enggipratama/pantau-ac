# Pantau AC

Alat pantau umur pakai komponen AC alat berat. Dipakai di lapangan, di layar ponsel, untuk melihat apa yang harus disiapkan hari ini.

## Identitas

Kertas bengkel, bukan dashboard teknologi. Latar hangat, tinta gelap, satu aksen baja untuk menu dan aksi utama. Warna status hanya menandai kondisi nyata: aman, siapkan, segera, lewat jadwal.

## Palet

Sumber tunggal: token di `src/styles.css` (`@theme`). Nilai default merek di `src/lib/site-rules.ts` (`DEFAULT_ACCENT`, `PAGE_BG`, `INK`) harus sama dengan token ini; email reset, manifest PWA, favicon dan pemilih warna Pengaturan memakainya.

- Latar `#f6f3ee`, kartu `#ffffff`, garis `#dce4e5`. Garis kontrol isian `#7a8a91` supaya kotak isian terlihat (kontras minimal 3:1). Tinta `#172b3b`, teks redup `#586978`.
- Baja `#07515c` dengan tinta `#f7f9fd`. Alasan: satu aksen untuk menu, tautan, dan tombol utama. Warna aksen custom (Pengaturan → Website) menggantikan `--color-steel`; gradien rail dan header dibangun dari variabel itu (`color-mix`), jadi tidak ada hex aksen yang ditulis langsung.
- Status: empat kondisi dari aturan jadwal, bukan dekorasi. Isian grafik naik dari terang ke gelap: Aman `#5fa57e`, Siapkan `#d99a1c`, Segera `#a8370a` (plus arsir), Lewat `#3f0b0b`. Alasan: tetap terbedakan saat buta warna. Badge dan legenda selalu memakai ikon dan teks, teks tetap AA. Warna status tidak dipakai untuk data netral.
- Tile ikon KPI hanya memakai tone token: steel, ok, prepare (amber), danger, neutral. Tidak ada biru/ungu di luar token.

## Huruf

IBM Plex Sans untuk teks. Alasan: terbaca di lapangan, karakter industri, bukan font bawaan model. IBM Plex Mono hanya untuk nomor unit dan angka HM, supaya angka tidak tertukar dengan teks.

## Radius dan jarak

Skala tetap: kontrol (tombol, isian, select, textarea, segmen) `rounded-lg`; badge `rounded-md`; kartu, panel, dialog dan popover besar `rounded-2xl`. Tidak ada override radius di CSS per halaman. Tidak ada bentuk pil kecuali avatar dan titik status. Target sentuh minimal 44px.

## Navigasi

Mulai 768px (tablet ke atas): menu penuh di header, sudah diukur muat di 768px untuk tamu dan admin. Di bawah 768px menu pindah ke bar bawah: tamu Hari ini, Daftar, Tren, HM, Lainnya; admin Hari ini, Catat, Daftar, HM, Lainnya. Lainnya membuka daftar halaman sisanya. Masuk admin/Keluar tetap di header. Bar bawah memakai jarak aman layar (safe-area) dan konten diberi ruang bawah agar tidak tertutup; dialog dan lembar bawah tampil di atas bar. Tidak ada menu yang terpotong.

## Tabel dan detail

Tabel data memakai kotak gulir berbatas: judul kolom dan kolom pertama (unit/komponen) tetap terlihat saat digulir, baris berselang warna, jumlah baris selalu tampil, daftar panjang memakai Tampilkan lagi. Kotak cari menempel di bawah header. Di HP tabel lebar menjadi kartu ringkas. Detail tambahan dibuka di dialog (layar lebar) atau lembar bawah (HP), bukan kartu yang memanjang.

## Tombol

Satu sistem (`src/lib/button-style.ts`, `src/components/button.tsx`). Semua tombol tinggi minimal 44px, padding 16px, huruf 16px di HP dan 14px mulai md, sudut rounded-lg, fokus terlihat 2px, nonaktif 50% dengan kursor not-allowed.
- Primer (isi steel, teks putih): satu per layar, untuk aksi utama seperti Simpan, Masuk, Tambah. Di HP aksi utama form selebar layar.
- Sekunder (garis steel, latar kartu, teks steel): Batal, Ubah, Unduh Excel, Impor Excel, Tampilkan lagi. Pilihan yang aktif memakai aria-pressed dengan latar steel muda.
- Ghost: Tutup, Semua indikator, tautan aksi ringan.
- Bahaya: isi merah hanya untuk Hapus di dialog konfirmasi. Di luar itu hapus berupa teks merah tanpa latar.
- Saat menyimpan: spinner + "Menyimpan…", tombol terkunci supaya tidak terkirim dua kali.
- Pilihan jenis catatan memakai segmented control (radio).

## Peringatan dan notifikasi

`Alert` punya tone info, sukses, perhatian (kuning), segera (oranye), dan bahaya (merah): ikon, judul tebal, satu kalimat, latar tipis, garis kiri 4px. Kontras teks minimal 4,5:1 dan tidak hanya mengandalkan warna. Error memakai role=alert, sukses role=status.
Toast sukses muncul di atas bar bawah (plus safe-area), hilang sendiri setelah 4 detik. Hapus selalu lewat dialog konfirmasi. Tamu melihat satu baris info "Mode lihat saja. Login admin untuk mencatat."

## Angka HM di kartu

Satu angka utama per kartu: aktual bila catatan HM unit paling lama 7 hari, selain itu estimasi = aktual + HM per hari × hari sejak catatan. Kartu menulis label aktual/est. dan tanggal catatannya. Rumus dan HM per hari hanya di halaman unit dan Panduan. Ini hanya tampilan; status dan KPI tetap dari mesin yang sama dengan Excel v6. Opsi status dari angka terburuk (`STATUS_USES_WORST_CASE`) disiapkan tapi mati.

## Komponen

Dialog dan daftar pilih memakai Radix (sudah terpasang) supaya fokus dan Escape benar. Gaya tetap token Pantau AC, bukan tema netral shadcn. File `components.json` mencatat setup itu.


ENERGY 1 / RHYTHM 1 / MOTION 1. Halaman seragam karena pemakai memindai status, bukan karena template. Gerak hanya hover dan fokus.
