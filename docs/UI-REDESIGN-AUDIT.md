# Audit & Rencana Rombak UI Pantau AC

Status: audit awal selesai, implementasi bertahap di branch `development`.
Keputusan desain: **compact · cream · balanced · seluruh aplikasi**.

## Batas perubahan

Rombak ini adalah perubahan presentation layer. Jangan mengubah:
- skema/migrasi database, isi database, data historis, atau proses backup;
- server functions, API contract, validasi input, kalkulasi HM/status/jadwal, atau aturan import/export;
- autentikasi, session, site isolation, role/capability checks, dan audit log;
- alur bisnis input, edit, approval, review mekanik, backlog, atau produktivitas.

Komponen boleh dipindah atau dibungkus ulang hanya jika props, state, event handler, route/search params, dan aksesibilitas perilaku tetap sama. Jangan menghapus fitur hanya untuk menyederhanakan tampilan.

## Kondisi repositori yang ditemukan

- React 19 + TanStack Start/Router + Tailwind CSS v4.
- `lucide-react` sudah terpasang; jangan menambah paket ikon.
- Komponen shadcn-style sudah ada di `src/components/ui/`, dengan Base UI/Radix primitives yang telah digunakan aplikasi.
- Design tokens cream, ink, steel, status, dan field sudah didefinisikan di `src/styles.css`.
- Komponen bersama yang sudah tersedia: `PageHeader`, `Card`, `Button`, `Badge`, `DataTable`, `Modal`, `Picker`, `Alert`, `EmptyState`, `RowAction`, `PageControls`, dan `KpiCard`.
- Shell ada di `src/components/shell.tsx`; halaman aplikasi berada di `src/routes/_app/`; halaman autentikasi ada di `src/routes/`.
- `DESIGN.md` merupakan referensi desain existing dan harus tetap menjadi sumber aturan visual, bukan membuat sistem kedua.

## Temuan audit awal

1. Fondasi visual sudah mengarah ke cream + steel, tetapi beberapa aturan tersebar di token CSS, utility class, `button-style.ts`, `table-style.ts`, dan `DESIGN.md`. Perubahan harus mengonsolidasikan aturan, bukan menambah override global yang saling bertabrakan.
2. Shell memiliki desktop icon rail, header global search, site picker, notification center, account menu, dan mobile bottom navigation. Ini perlu dirapikan secara visual tanpa mengubah filter menu berdasarkan role, perpindahan site, unread count, atau pencarian yang dibatasi snapshot site aktif.
3. Halaman menggunakan campuran komponen bersama dan utility class per halaman. Migrasi harus dimulai dari komponen bersama agar perbaikan tombol, badge, card, field, tabel, dan dialog berlaku konsisten.
4. Tabel menggunakan pola berbeda antarhalaman. Standar baru harus membatasi tinggi area data, mempertahankan header saat scroll, memberi pagination atau progressive loading, dan menyediakan layout mobile yang terbaca tanpa memotong tindakan.
5. Halaman padat data (Hari ini, Monitoring, Tren, Backlog, Karyawan, Master, Pengaturan, Chat) membutuhkan prioritas konten dan hierarchy yang lebih jelas. Jangan mengubah isi perhitungan atau data yang disajikan.
6. Login, reset password, dan change password menggunakan AuthFrame dan branding dinamis. Tampilan dapat disegarkan, tetapi proses auth, pesan error, dan redirect harus tetap utuh.
7. Grafik memakai Recharts dan komponen chart internal. Pertahankan dataset, tooltip/detail popup, legenda status, dan interaksi drill-down; ubah layout dan keterbacaan saja.

## Arah design system

### Palet
- Canvas utama: warm cream `#f6f3ee`.
- Surface/kartu: putih hangat `#ffffff`.
- Tinta utama: navy ink `#172b3b`.
- Teks sekunder: `#586978`.
- Border: `#dce4e5`; field border `#7a8a91`.
- Aksen utama: steel `#07515c`, dengan dukungan accent custom dari Pengaturan.
- Warna status tetap menggunakan token status existing. Warna status hanya menyampaikan kondisi operasional, bukan dekorasi.
- Hindari menambah warna brand hard-coded di komponen. Gunakan token dan dukung accent custom.

### Kepadatan dan bentuk
- Compact dengan balanced density: kurangi padding kosong dan tinggi komponen yang tidak perlu, tetapi jangan mengecilkan teks penting.
- Jarak halaman konsisten; kelompok kontrol rapat dan memiliki pemisah visual yang jelas.
- Kontrol standar 40px; aksi tabel 36px; badge ringkas dan satu ukuran.
- Card menggunakan padding konsisten, judul jelas, dan tinggi seragam hanya jika isi sebanding.
- Hindari shadow berat, gradient dekoratif berlebihan, dan radius berbeda-beda.

### Tipografi dan ikon
- Pertahankan IBM Plex Sans dan IBM Plex Mono untuk angka teknis/unit/HM.
- Gunakan Lucide untuk ikon; ukuran dan stroke konsisten. Ikon harus sesuai makna tindakan.
- Jangan memakai emoji sebagai pengganti ikon navigasi atau tindakan.
- Status selalu memiliki label teks dan ikon/pola, bukan warna saja.

### Pola komponen
- Page header: judul, deskripsi singkat, tindakan utama; tidak menambah eyebrow berulang yang tidak membantu orientasi.
- Buttons: satu primary action per konteks; secondary untuk aksi lain; ghost untuk aksi ringan; destructive hanya pada konteks konfirmasi.
- Cards: gunakan untuk kelompok informasi yang punya satu tujuan; hindari kartu hanya untuk membungkus satu baris.
- Tables: bounded scroll area, sticky header, first column sticky bila membantu, jumlah data, pagination/load more, dan mobile card/table treatment yang jelas.
- Filters: tampilkan pencarian dan filter paling sering digunakan; filter lanjutan berada di popover/drawer dengan jumlah filter aktif yang terlihat.
- Forms: label konsisten, bantuan seperlunya, error dekat field, aksi utama mudah dijangkau di mobile.
- Dialog/drawer: gunakan dialog di desktop dan drawer di mobile melalui primitive bersama; pertahankan focus trap, Escape, dan safe area.
- Empty/loading/error states: gunakan komponen bersama dan bahasa yang jelas.
- Charts: judul dan satu kalimat konteks, legenda tidak bertumpuk, ukuran label responsif, detail melalui popup yang sudah ada.

## Matriks cakupan

| Area | File utama | Fokus UI |
|---|---|---|
| Shell & navigasi | `src/components/shell.tsx` | Header, search, site picker, notification, profile, desktop rail, mobile nav |
| Autentikasi | `src/components/auth-frame.tsx`, `src/routes/login.tsx`, reset/change password | Layout login dan field; auth tidak berubah |
| Hari ini | `src/routes/_app/index.tsx` | Prioritas, KPI, grafik, ringkasan |
| Catat | `src/routes/_app/input.tsx` | Form ringkas, riwayat input, draft, import |
| Monitoring & HM | `monitoring.tsx`, `hm.tsx`, `unit.$cn.tsx` | Tabel, kartu part, filter, detail |
| Backlog & kebutuhan | `backlog.tsx`, `kebutuhan-part.tsx` | Prioritas, status, tindakan per unit/part |
| Tren & semua site | `tren.tsx`, `semua-site.tsx` | Grafik, filter periode, perbandingan |
| Master & karyawan | `master.tsx`, `karyawan.tsx` | CRUD, import/export, tabel, produktivitas |
| Chat | `chat.tsx` | Daftar percakapan, pesan, presence, composer |
| Panduan & pengaturan | `panduan.tsx`, `pengaturan.tsx` | Konten, tabs, form konfigurasi, backup |

## Urutan implementasi

1. Design tokens dan aturan komponen bersama.
2. Shell, navigasi, header, login.
3. Komponen data: card, table, filters, pagination, forms, dialog.
4. Halaman operasional: Hari ini, Catat, Monitoring, HM, Unit, Backlog, Kebutuhan Part.
5. Halaman analitik dan administrasi: Tren, Semua Site, Master, Karyawan, Chat, Panduan, Pengaturan.
6. QA desktop/mobile, keyboard/accessibility, role-based navigation, site isolation, regression tests, typecheck/lint/build.

## Checklist regresi wajib

- Login, logout, reset password, ganti password, dan sesi.
- Menu/aksi yang terlihat untuk setiap role.
- Site picker dan data yang tampil hanya untuk site yang diizinkan.
- Input GANTI KOMPONEN dan UPDATE HM, termasuk validasi serta draft.
- Edit riwayat dan relasi mekanik master.
- Rumus HM, status, jadwal, KPI, grafik, drill-down, dan export.
- Import master, review, backup, dan pengaturan.
- Chat, unread count, presence, mention, reaction, dan hak hapus pesan.
- Tabel panjang, filter, pagination, popup, safe-area, dan layout mobile.

## Status pengerjaan

- [x] Konfirmasi keputusan visual dan batas perubahan.
- [x] Audit struktur repositori, shell, komponen bersama, halaman utama, autentikasi, dan design tokens.
- [x] Fondasi design system: dokumentasi compact-cream, spacing Card/PageHeader/KPI, density tabel, shell, dan tipografi.
- [x] Penyelarasan compact pada halaman Semua Site, Master, Karyawan, Pengaturan, dan Panduan; header navy/steel dikembalikan konsisten di desktop dan mobile.
- [x] Penyempurnaan tabel Monitoring, Riwayat Pergantian, dan Riwayat Unit: area tabel memiliki lebar minimum yang terukur, scroll horizontal tetap berada di area tabel, dan header tabel melekat saat scroll; layout kartu mobile yang sudah ada dipertahankan.
- [x] Penyelarasan popup bersama: lebar dialog desktop default diperluas agar form tidak terlalu sempit, tinggi dialog/drawer dibatasi mengikuti viewport, area isi tetap dapat di-scroll, dan padding bawah menghormati safe area perangkat.
- [x] Penyelarasan kontrol form bersama: textarea memakai tinggi awal yang layak untuk input multi-baris, dapat diubah ukurannya, dan tidak memakai shadow dekoratif; input, select, combobox, date picker, serta tombol tetap menggunakan token kontrol bersama 40px dan target sentuh yang konsisten.
- [x] Penyelarasan surface kartu: kartu Part, kartu umum, dan filter Periode tidak lagi memakai shadow dekoratif yang berbeda-beda; hierarchy memakai border, surface, dan state hover yang konsisten.
- [x] Pemeriksaan halaman Monitoring, Backlog, Master Karyawan, dan Master Data: surface filter/kartu dirapikan agar konsisten; tombol aksi tabel memakai label dan target sentuh yang lebih nyaman tanpa mengubah handler atau aturan akses.
- [x] Tombol aksi baris disederhanakan menjadi ikon saja dengan warna semantik (lihat/biru, ubah/amber, hapus/merah, selesai/hijau) serta nama aksesibilitas dan tooltip.
- [x] Master Karyawan: aksi Keluarkan dihilangkan dari UI agar tidak membingungkan dengan status Nonaktif; tombol Hapus hanya tersedia di popup edit khusus Superadmin, dengan pemeriksaan riwayat mekanik dan keanggotaan lintas-site sebelum penghapusan permanen.
- [x] Aksi ikon diperkecil menjadi 32px dengan warna solid semantik; kartu kecil Master Karyawan dan daftar master dibuat dua kolom mobile dengan tinggi seragam.
- [x] Pass UI Tren, Catat, Unit, dan Chat: legenda grafik Tren dibuat responsif agar tidak bertumpuk; filter dan surface Chat dirapikan; layout Catat tetap satu halaman dengan area daftar internal; kartu Part Unit mempertahankan dua kolom mobile.
