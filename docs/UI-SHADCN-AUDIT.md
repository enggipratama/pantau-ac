# MEKTEK — audit UI dan migrasi shadcn/ui

Branch kerja: **development**. Jangan merge atau push ke **main** tanpa persetujuan pemilik.

## Prinsip desain

- Identitas biru tua/krem, token Tailwind CSS 4 dan Radix UI yang sudah ada tetap digunakan.
- Bento grid mengikuti konten. Ringkasan KPI: 2 kolom pada ponsel dan 4 kolom pada desktop lebar. Komponen data pendek: 1 kolom ponsel dan 2 kolom desktop. Tabel berkolom banyak tetap berupa tabel pada desktop dan daftar ringkas pada mobile.
- Jangan memaksa semua daftar menjadi kartu besar; hindari kolom terakhir yang kosong karena card-spans arbitrer.
- Tidak ada `w-screen` atau `w-full shrink-0` pada grup tombol desktop; gunakan `min-w-0` dan batas lebar eksplisit.
- Hierarki tipografi berdasarkan konteks, bukan selector CSS global `h2`.
- Semua popup pengubah data mempertahankan mekanisme otorisasi server dan onClose.
- Semua perubahan UI tidak boleh mengubah rumus HM, validasi, penyimpanan, otorisasi, dan data.

## Komponen shadcn yang tersedia/digunakan

Sebelum audit: Button, Card, Badge, Input, Select, Combobox, Calendar/DatePicker, Dialog, AlertDialog, Sheet, Popover, Chart, Sonner/Toast.

Ditambahkan dalam migrasi ini:
- `ui/bento-grid.tsx`: BentoGrid dan BentoItem dengan kolom responsif.
- `ui/table.tsx`: Table, TableHeader, TableBody, TableFooter, TableRow, TableHead, TableCell, TableCaption.
- `ui/tabs.tsx`: Tabs, TabsList, TabsTrigger, TabsContent (Radix).
- `ui/textarea.tsx`: Textarea (termasuk message composer).
- `ui/message.tsx`: Message dan MessageContent untuk bubble pesan, tanpa mengubah API chat.
- `ui/pagination.tsx`: Pagination, PaginationContent, PaginationPrevious, PaginationNext.
- `ui/empty.tsx`: Empty, EmptyHeader, EmptyTitle, EmptyDescription, EmptyContent.

## Area yang dimigrasikan

| Area | Implementasi |
|---|---|
| Dashboard | Kartu aktivitas mengikuti ruang dashboard; tata letak bento operasional yang sudah ada dipertahankan |
| Monitoring / Daftar Part | Bento KPI + Table shadcn; toolbar export tetap terbatasi |
| Catat | Pagination shadcn, tanpa teks Hal. X / Y |
| Data Master | Bento KPI, Tabs dengan navigasi keyboard, Card untuk entri, Table untuk unit |
| HM | Bento KPI dan Table |
| Tren | Bento KPI, visualisasi chart yang sudah ada tetap dipertahankan |
| Detail Unit | Bento KPI dan Table riwayat |
| Semua Site | Bento KPI dan daftar site responsif |
| Chat | Card percakapan, Message/MessageContent, Input, Textarea, Alert; menu dan aksi tetap ada |
| Pengaturan | Tabs shadcn dengan scroll horizontal pada ponsel |
| Panduan | Table shadcn |
| Login/reset/lupa/ganti kata sandi | Card autentikasi bersama |
| Navigasi | Input pencarian dan Popover shadcn |
| Status kosong | Empty shadcn |
| Global | CSS heading dan wrap diperbaiki agar utility tiap komponen tidak tertimpa |

## Pemeriksaan manual sebelum persetujuan main

1. Bandingkan 360, 390, 768, 1024, 1440 dan 1920 px: tidak ada overflow horizontal.
2. Uji bento KPI (angka besar, kata panjang, 0 data); card tidak menghilangkan teks.
3. Uji halaman Catat: filter, pencarian, pagination; buat/edit catatan.
4. Data Master: empat tab, input pencarian, tambah/ubah item, import/export Excel; file besar dan hasil review.
5. Monitoring, HM, Detail Unit: tombol Lihat/Ubah, scroll tabel, filter, jumlah hasil.
6. Chat: daftar ruangan, pesan masuk/keluar, reply, edit, hapus, reaction, mention, pencarian, scrolling dan keyboard mobile.
7. Popup/dialog: fokus keyboard, escape, backdrop, scroll body, bagian bawah aman di ponsel.
8. Tes akses viewer/admin/superadmin dan berganti site; jangan mengubah izin akses.
9. Sonner toast, peringatan, konfirmasi hapus, loading, empty state.
10. Periksa screenshot nyata sebelum menyetujui merge ke main.

## Catatan

Build READY dari Vercel memvalidasi bundling, **bukan** menjamin screenshot seluruh breakpoint atau keberhasilan uji interaksi dengan sesi login. Komponen khusus aplikasi tidak seluruhnya harus diganti dengan komponen generik jika itu merusak fungsi atau desain. Review visual dan perilaku tetap diperlukan di development.

## Migrasi komponen permintaan 20 November 2026

Dokumentasi referensi: https://ui.shadcn.com/docs/components/base/.
Project saat ini menggunakan **shadcn-style components dengan Radix UI**, bukan runtime **Base UI**.
Tidak ada `@base-ui/react` pada `package-lock.json`. Mengganti runtime dari Radix ke Base UI adalah migrasi dependensi dan API tersendiri; jangan menyebut kompatibilitas visual sebagai pemasangan paket Base UI resmi.

| Komponen diminta | Kondisi pada development | Penerapan |
|---|---|---|
| Alert | Sudah terintegrasi | `components/alert.tsx` dan `ui/alert.tsx` di form, dashboard, chat, error |
| Alert Dialog | Sudah terintegrasi | `ui/alert-dialog.tsx`, `ConfirmDialog`, konfirmasi hapus user/site/chat |
| Badge | Sudah terintegrasi | Status part, role chat, akses pengguna |
| Combobox | Sudah terintegrasi | `components/combobox.tsx`, pencarian unit/part, label terhubung |
| Data Table | Diperluas | `ui/data-table.tsx` berbasis TanStack Table v8 untuk Master Unit; tabel lain tetap `ui/table.tsx` |
| Date Picker | Sudah terintegrasi | Popover + Calendar, tanggal ISO tidak diubah |
| Dialog | Sudah terintegrasi | Desktop Modal + fokus dan batas viewport |
| Drawer | Ditambahkan dan dipakai | Mobile Modal memakai Vaul Drawer |
| Field | Ditambahkan dan dipakai | Form selector, Combobox, Date Picker dengan label yang berasosiasi |
| Hover Card | Tidak dipaksakan | Tidak ada pemicu pratinjau/preview kartu yang membutuhkannya. Dependensi dedicated hover-card juga belum terpasang; jangan menggantikan tooltip dengan hover-card palsu |
| Label | Ditambahkan dan dipakai | Selector, tanggal, status Switch |
| Message | Sudah terintegrasi | Chat memakai `Message` dengan `Bubble`, reaksi, reply, mention |
| Pagination | Diterapkan menyeluruh | `PageControls`: Master, HM, Unit, Monitoring, Catat; Catat tanpa teks nomor halaman |
| Popover | Sudah terintegrasi | Chat, Combobox, Date Picker, notifikasi |
| Radio Group | Ditambahkan dan dipakai | SegmentedControl menggunakan keyboard arrow navigation |
| Scroll Area | Ditambahkan dan dipakai | Notifikasi navigasi tanpa scrollbar browser kasar |
| Select | Sudah terintegrasi | Form dan `PageControls` memakai Radix Select |
| Skeleton | Ditambahkan dan dipakai | Chat loading dan editor profil |
| Switch | Ditambahkan dan dipakai | Status aktif/nonaktif user dalam Pengaturan, bukan konfirmasi hapus |
| Table | Sudah terintegrasi | Monitoring, Unit, HM, Panduan, Master |
| Toast | Sudah terintegrasi | Sonner dari shadcn-style Toaster, aman di atas navbar mobile; tidak mengganti mekanisme notifikasi dengan sistem kedua |

### Aturan perlindungan fungsional

- Semua perubahan di sini hanya untuk `development`; `main` tidak tersentuh.
- Perubahan tampilan tidak boleh mengubah API, data, permission, atau perhitungan HM.
- Table/DataTable tetap menggunakan pagination terkontrol agar tidak melakukan slicing dua kali.
- Drawer dipakai untuk popup formulir pada mobile; penghapusan tetap AlertDialog yang meminta konfirmasi.
- Notifikasi Sonner tetap satu sumber; jangan membuat toast ganda.
- Hover Card bukan keharusan pada setiap nama; pada perangkat sentuh tidak ada hover.

### Status QA dan keterbatasan

Pemeriksaan kode serta hasil build memvalidasi integrasi tingkat source/bundle, **belum** menjamin interaksi terautentikasi, kontras semua variasi, pembacaan screen reader, dan screenshot tiap breakpoint. Wajib cek secara manual di development sebelum mengizinkan main.
