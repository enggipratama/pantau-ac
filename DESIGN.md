# Pantau AC

Alat pantau umur pakai komponen AC alat berat. Dipakai di lapangan, di layar ponsel, untuk melihat apa yang harus disiapkan hari ini.

## Identitas

Kertas bengkel, bukan dashboard teknologi. Latar hangat, tinta gelap, satu aksen baja untuk menu dan aksi utama. Warna status hanya menandai kondisi nyata: aman, siapkan, segera, lewat jadwal.

## Palet

Sumber tunggal: token di `src/styles.css` (`@theme`). Nilai default merek di `src/lib/site-rules.ts` (`DEFAULT_ACCENT`, `PAGE_BG`, `INK`) harus sama dengan token ini; email reset, manifest PWA, favicon dan pemilih warna Pengaturan memakainya.

- Latar `#f6f3ee`, kartu `#ffffff`, garis `#dce4e5`. Garis kontrol isian `#7a8a91` supaya kotak isian terlihat (kontras minimal 3:1). Tinta `#172b3b`, teks redup `#586978`.
- Baja `#07515c` dengan tinta `#f7f9fd`. Alasan: satu aksen untuk menu, tautan, dan tombol utama. Warna aksen custom (Pengaturan → Website) menggantikan `--color-steel`; gradien rail dan header dibangun dari variabel itu (`color-mix`), jadi tidak ada hex aksen yang ditulis langsung.
- Status: empat kondisi dari aturan jadwal, bukan dekorasi. Isian grafik naik dari terang ke gelap: Aman `#5fa57e`, Siapkan `#d99a1c`, Segera `#a8370a` (plus arsir), Lewat `#3f0b0b`. Alasan: tetap terbedakan saat buta warna. Badge dan legenda selalu memakai ikon dan teks, teks tetap AA. Warna status tidak dipakai untuk data netral.
- Tile ikon KPI hanya memakai tone token: steel, ok, prepare (amber), danger, neutral. Tidak ada biru/ungu di luar token. Kartu KPI ringkas: tile 32px, angka text-lg (xl dari sm). Keterangan 2-3 kata dalam satu baris (truncate hanya pengaman), semua kartu dalam satu baris sama tinggi.

## Huruf

IBM Plex Sans untuk teks. Alasan: terbaca di lapangan, karakter industri, bukan font bawaan model. IBM Plex Mono hanya untuk nomor unit dan angka HM, supaya angka tidak tertukar dengan teks.

## Radius dan jarak

Skala tetap: kontrol (tombol, isian, select, textarea, segmen) `rounded-lg`; badge `rounded-md`; kartu, panel, dialog dan popover besar `rounded-2xl`. Tidak ada override radius di CSS per halaman. Tidak ada bentuk pil kecuali avatar, titik status, chip online dan reaksi chat. Kontrol standar 40px; aksi baris 36px.

## Navigasi

Mulai 768px (tablet ke atas): menu penuh di header, sudah diukur muat di 768px untuk tamu dan admin. Di bawah 768px menu pindah ke bar bawah: tamu Hari ini, Daftar, Tren, HM, Lainnya; admin Hari ini, Catat, Daftar, HM, Lainnya. Lainnya membuka daftar halaman sisanya. Masuk admin/Keluar tetap di header. Bar bawah memakai jarak aman layar (safe-area) dan konten diberi ruang bawah agar tidak tertutup; dialog dan lembar bawah tampil di atas bar. Tidak ada menu yang terpotong.

## Tabel dan detail

Tabel data memakai kotak gulir berbatas: judul kolom dan kolom pertama (unit/komponen) tetap terlihat saat digulir, baris berselang warna, jumlah baris selalu tampil, daftar panjang memakai Tampilkan lagi. Kotak cari menempel di bawah header. Di HP tabel lebar menjadi kartu ringkas. Detail tambahan dibuka di dialog (layar lebar) atau lembar bawah (HP), bukan kartu yang memanjang.

## Tombol

Satu sistem (`src/lib/button-style.ts`, `src/components/button.tsx`). Ukuran `default` 40px (padding 14px), `sm` 36px untuk aksi di baris daftar (Lihat/Ubah/Detail; di HP cukup ikon + aria-label), `icon`/`iconSm` persegi 40/36px. Huruf 14px semibold di semua layar; jangan override ukuran huruf per tombol supaya satu grup tombol selalu sama. Sudut rounded-lg, fokus terlihat 2px, nonaktif 50% dengan kursor not-allowed. Hapus di form/dialog memakai `dangerSoft` (latar merah lembut berbingkai), konfirmasi akhir memakai `danger`.
- Primer (isi steel, teks putih): satu per layar, untuk aksi utama seperti Simpan, Masuk, Tambah. Di HP aksi utama form selebar layar.
- Sekunder (garis steel, latar kartu, teks steel): Batal, Ubah, Unduh Excel, Impor Excel, Tampilkan lagi. Pilihan yang aktif memakai aria-pressed dengan latar steel muda.
- Ghost: Tutup, Semua indikator, tautan aksi ringan.
- Bahaya: isi merah hanya untuk Hapus di dialog konfirmasi. Pintu masuk hapus di form/dialog berupa tombol `dangerSoft` berbingkai; teks merah polos hanya untuk ikon hapus di header chat.
- Aksi baris (Lihat/Ubah) di semua daftar, kartu dan tabel memakai `RowAction` (`src/components/row-action.tsx`): tombol sekunder 36px, ikon + teks pendek "Lihat" / "Ubah", sama di HP dan desktop. Tidak ada versi ikon saja per halaman.
- Aksi di header halaman (Atur plan, Backlog Unit, Tambah Backlog, Lihat monitoring) ukuran `sm`, sejajar dengan chip header 36px.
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

## Lapisan (z-index)

Topbar dan nav bawah HP `z-40`, dialog/sheet/drawer `z-50`, alert dialog `z-[70]`, semua popup (Select, Combobox, Popover, DatePicker, menu) `z-[80]` lewat portal ke body, toast `z-[100]`. Popup halaman memakai `useFloatingBars` (`src/lib/use-floating-bars.ts`): collisionPadding setinggi topbar/nav sehingga popup membalik arah alih-alih menutupi bar, dan menutup sendiri bila pemicunya tergulir ke bawah bar. Kartu dan kontainer tidak boleh memberi z-index yang menjebak popup.

## Grafik

Sumbu bulan memakai `monthAxisProps` (`src/lib/chart-axis.ts`) di Hari ini dan Tren: semua bulan tampil sebagai "Jan", "Feb", ... 10px di HP, 12px mulai 640px.


## Arah visual compact (UI refresh 2026-12)

Keputusan rombak UI: compact, palet cream, cakupan seluruh aplikasi, balanced density. Aturan di bawah menyempurnakan aturan sebelumnya dan menjadi acuan saat komponen/halaman dimigrasikan.

- Canvas cream tetap dominan; steel/navy adalah aksen dan navigasi, bukan latar besar di seluruh halaman.
- Kurangi padding kartu default menjadi 12px mobile dan 16px desktop. Jarak antarkelompok 12–16px; jarak di dalam grup 8–12px.
- Kontrol utama tetap 40px agar mudah disentuh; aksi baris 36px. Jangan mengecilkan area sentuh mobile di bawah 36px.
- Card header lebih rapat; judul 14–16px, deskripsi 12px. Angka KPI boleh lebih besar tetapi tidak menambah tinggi kartu secara tidak perlu.
- Tabel memakai header 40px dan baris sekitar 40px; area tabel dibatasi tinggi dengan scroll internal. Pagination tetap terlihat di luar area scroll.
- Hindari shadow dekoratif. Gunakan border lembut dan perbedaan surface untuk membentuk hierarchy.
- Semua halaman memakai satu pola PageHeader, Card, Button, Badge, Field, Alert, Table, Modal/Drawer. Hindari utility class yang membuat varian komponen baru tanpa alasan.
- Desktop dan mobile berbagi struktur informasi yang sama. Navigasi boleh berbeda bentuk, tetapi tujuan dan aturan akses harus sama.
- Warna cream harus tetap terlihat sebagai identitas walau accent custom diubah. Accent custom hanya menggantikan steel sesuai mekanisme branding yang ada.

### Aturan migrasi aman

Satu PR/commit sebaiknya fokus pada design system atau satu kelompok halaman. Perubahan UI tidak boleh mengubah route, search params, loader/server function, schema, API call, event handler, role check, atau rumus data. Setelah tiap tahap jalankan typecheck, lint, auth invariant, unit/integration tests, dan build tanpa migrasi database.