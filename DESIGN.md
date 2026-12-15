# Pantau AC

Alat pantau umur pakai komponen AC alat berat. Dipakai di lapangan, di layar ponsel, untuk melihat apa yang harus disiapkan hari ini.

## Identitas

Kertas bengkel, bukan dashboard teknologi. Latar hangat, tinta gelap, satu aksen baja untuk menu dan aksi utama. Warna status hanya menandai kondisi nyata: aman, siapkan, segera, lewat jadwal.

## Palet

Sumber tunggal: token di `src/styles.css` (`@theme`). Nilai default merek di `src/lib/site-rules.ts` (`DEFAULT_ACCENT`, `PAGE_BG`, `INK`) harus sama dengan token ini; email reset, manifest PWA, favicon dan pemilih warna Pengaturan memakainya.

- Latar `#f6f3ee`, kartu `#ffffff`, garis `#dce4e5`. Garis kontrol isian `#7a8a91` supaya kotak isian terlihat (kontras minimal 3:1). Tinta `#172b3b`, teks redup `#586978`.
- Baja `#07515c` dengan tinta `#f7f9fd`. Alasan: satu aksen untuk menu, tautan, dan tombol utama. Warna aksen custom (Pengaturan → Website) menggantikan `--color-steel`; rail dan header HP berwarna steel solid dari variabel itu, jadi tidak ada hex aksen yang ditulis langsung dan tidak ada gradien dekoratif.
- Status: empat kondisi dari aturan jadwal, bukan dekorasi. Isian grafik naik dari terang ke gelap: Aman `#5fa57e`, Siapkan `#d99a1c`, Segera `#a8370a` (plus arsir), Lewat `#3f0b0b`. Alasan: tetap terbedakan saat buta warna. Badge dan legenda selalu memakai ikon dan teks, teks tetap AA. Warna status tidak dipakai untuk data netral.
- Tile ikon KPI hanya memakai tone token: steel, ok, prepare (amber), danger, neutral. Tidak ada biru/ungu di luar token. Pengecualian eksplisit: warna badge chat kustom adalah pilihan pengguna sendiri (steel/biru/hijau/emas/ungu di `src/lib/chat-badge-style.ts`), bukan warna sistem, dan tidak dipakai di luar badge chat. Kartu KPI: ikon tile 32px dan label 12px sebaris di atas, angka besar 24px di bawahnya, keterangan paling bawah, semua kartu dalam satu baris sama tinggi.

## Huruf

IBM Plex Sans 400/500/600/700 untuk teks (700 wajib dimuat di `__root.tsx`). Alasan: terbaca di lapangan, karakter industri, bukan font bawaan model. IBM Plex Mono hanya untuk nomor unit (CN) dan angka HM, supaya angka tidak tertukar dengan teks. Skala: judul halaman 24-28px/700, judul section 15-16px/600, body 14px, meta 12px, teks mikro minimal 11px. Satu-satunya pengecualian 10px adalah sumbu grafik di HP. Tidak ada eyebrow berbahasa Inggris; istilah konsisten Bahasa Indonesia: Unduh/Impor, Ubah, Lihat saja, super admin.

## Radius dan jarak

Skala tetap: badge `rounded-md`; kontrol (tombol, isian, select, textarea, segmen) `rounded-lg`; panel kecil (popover, dropdown, alert, toast, tabs) `rounded-xl`; kartu, panel besar dan dialog `rounded-2xl`. Tidak ada override radius di CSS per halaman. Tidak ada bentuk pil kecuali avatar, titik status, chip online dan reaksi chat. Flat: border lembut membentuk hierarchy di atas canvas cream dan kartu putih; tidak ada shadow dekoratif dan tidak ada hover lift kartu. Shadow hanya untuk overlay (dialog, popover, dropdown, toast). Kontrol utama 40px; aksi baris 36px; target sentuh minimal 36px dan aksi sering 44px di HP. Padding kartu 12px di HP / 16px desktop; jarak antarkelompok 12-16px, di dalam grup 8-12px.

## Navigasi

Breakpoint navigasi 1024px (`lg`). Mulai 1024px: rail steel solid selebar 96px di kiri dengan label menu penuh tidak terpotong ("Kebutuhan Part" tampil dua baris) dan topbar terang (`bg-card`, `border-b`) di atas workspace cream; pencarian di kiri-tengah topbar, aksi kanan berkelompok rapi. Di bawah 1024px (HP dan tablet): header steel solid dan menu pindah ke bar bawah: tamu Hari ini, Daftar, Tren, HM, Lainnya; admin Hari ini, Catat, Daftar, HM, Lainnya. Catat sama persis dengan menu lain (ikon+label, aktif latar soft teks steel bold) dan bukan tombol primer terisi steel. Lainnya membuka daftar halaman sisanya. Masuk admin/Keluar tetap di header. Bar bawah memakai jarak aman layar (safe-area) dan konten diberi ruang bawah agar tidak tertutup; dialog dan lembar bawah tampil di atas bar. Tidak ada menu yang terpotong. Desktop dan HP berbagi struktur informasi yang sama; bentuk navigasi boleh berbeda, tujuan dan aturan akses sama.

## Tabel dan detail

Tabel data memakai kotak gulir berbatas: header 40px berlatar soft dan sticky, baris ±40px, zebra halus, hover latar soft, angka tabular (`tabular-nums`) rata kanan untuk kolom angka, judul kolom dan kolom pertama (unit/komponen) tetap terlihat saat digulir, jumlah baris selalu tampil. Kolom aksi menempel kanan berlatar kartu saat tabel digulir horizontal (kelas `table-sticky-action` atau `meta.sticky` pada DataTable). Footer tabel: jumlah dan pagination satu baris, di HP bertumpuk. Pagination berada di luar area scroll dan selalu terlihat (bukan tombol Tampilkan lagi di dalam scroll). Kotak cari menempel di bawah header. Di HP tabel lebar menjadi list dua tingkat: kiri judul+meta, kanan angka kunci + badge, aksi di baris bawah sama lebar. Kartu part: rel status 4px di kiri, baris atas CN mono + badge, komponen 16px, Sisa HM besar 20-24px tabular, grid meta 3 kolom (Sisa hari, Jadwal, Umur pakai), footer aksi sama lebar. Detail tambahan dibuka di dialog (layar lebar) atau lembar bawah (HP), bukan kartu yang memanjang.

## Dropdown dan form

Dropdown/select/combobox: trigger 40px `rounded-lg` border field, isi popover `rounded-xl` border + shadow overlay, item minimal 36px (`min-h-9`), sorotan latar soft, centang untuk yang terpilih, pencarian sticky bila ada, keadaan kosong berteks jelas, dan keyboard berfungsi penuh. Form: label 13-14px, input 40px `rounded-lg` border field, helper 12px, error di bawah field, fokus ring steel terlihat, field wajib bertanda. Tabs, switch dan radio memakai target minimal 36px; pagination dan page-controls `min-h-9` dengan teks 14px.

## Tombol

Satu sistem (`src/lib/button-style.ts`, `src/components/ui/button.tsx`). Ukuran `default` 40px (padding 14px), `sm` 36px untuk aksi di baris daftar (Lihat/Ubah/Detail, selalu ikon + teks, sama di HP dan desktop), `icon`/`iconSm` persegi 40/36px. Huruf 14px semibold di semua layar; jangan override ukuran huruf per tombol supaya satu grup tombol selalu sama. Sudut rounded-lg, fokus terlihat 2px, nonaktif 50% dengan kursor not-allowed. Hapus di form/dialog memakai `dangerSoft` (latar merah lembut berbingkai), konfirmasi akhir memakai `danger`.
- Primer (isi steel, teks putih): satu per layar, untuk aksi utama seperti Simpan, Masuk, Tambah, dan selalu paling kanan dalam grup aksinya. Menu Catat bukan primer. Di HP aksi utama form selebar tersedia.
- Sekunder (border, latar kartu, teks steel): Batal, Ubah, Unduh, Impor. Pilihan yang aktif memakai aria-pressed dengan latar steel muda.
- Ghost: Tutup, Semua indikator, tautan aksi ringan.
- Bahaya: isi merah hanya untuk Hapus di dialog konfirmasi. Pintu masuk hapus di form/dialog berupa tombol `dangerSoft` berbingkai; teks merah polos hanya untuk ikon hapus di header chat.
- Aksi baris (Lihat/Ubah) di semua daftar, kartu dan tabel memakai `RowAction` (`src/components/row-action.tsx`): tombol sekunder 36px, ikon + teks pendek "Lihat" / "Ubah", sama di HP dan desktop. Tidak ada versi ikon saja per halaman.
- Aksi di header halaman (Atur plan, Backlog Unit, Tambah Backlog, Lihat monitoring) ukuran `sm`, sejajar dengan chip header 36px.
- Saat menyimpan: spinner + "Menyimpan…" (prop opsional `loading` pada Button, atau spinner manual setara), tombol terkunci supaya tidak terkirim dua kali.
- Pilihan jenis catatan memakai segmented control (radio) selebar wadah dengan segmen sama lebar; tabs sama.
- PageHeader: judul+deskripsi kiri, grup aksi kanan sejajar dengan primer paling kanan; di HP aksi turun jadi baris penuh di bawah judul dan membagi lebar sama rata.
- Toolbar daftar/tabel (`Toolbar`): cari di kiri tumbuh, filter di tengah, aksi Unduh/Impor/Tambah di kanan; HP bertumpuk cari penuh lalu filter dan aksi dalam baris gulir horizontal. Chip filter aktif (`ChipRow`) satu baris gulir horizontal.
- Footer form (`FormActions`) dan modal/drawer: Batal kiri, Simpan kanan; di HP sticky di bawah berlatar kartu bergaris atas dengan dua tombol sama lebar. Footer kartu (`CardActions`) aksi sama lebar membagi ruang.
- Form memakai kartu section (`SectionCard`: header judul+keterangan, body) dan `FormGrid` dua kolom mulai sm untuk field pendek, satu kolom HP.
- Modal/drawer: header tetap, body gulir, footer tetap tombol sama lebar di HP. Empty state tengah dengan ikon, judul, keterangan, dan satu aksi pemulihan.

## Peringatan dan notifikasi

`Alert` punya tone info, sukses, perhatian (kuning), segera (oranye), dan bahaya (merah): ikon, judul tebal, satu kalimat, latar tipis, garis kiri 4px. Kontras teks minimal 4,5:1 dan tidak hanya mengandalkan warna. Error memakai role=alert, sukses role=status.
Toast sukses muncul di atas bar bawah (plus safe-area), hilang sendiri setelah 4 detik. Hapus selalu lewat dialog konfirmasi. Tamu melihat satu baris info "Mode lihat saja. Login admin untuk mencatat."

## Angka HM di kartu

Satu angka utama per kartu: aktual bila catatan HM unit paling lama 7 hari, selain itu estimasi = aktual + HM per hari × hari sejak catatan. Kartu menulis label aktual/est. dan tanggal catatannya. Rumus dan HM per hari hanya di halaman unit dan Panduan. Ini hanya tampilan; status dan KPI tetap dari mesin yang sama dengan Excel v6. Opsi status dari angka terburuk (`STATUS_USES_WORST_CASE`) disiapkan tapi mati.

## Komponen

Dialog, daftar pilih, tabs, switch, radio dan toast memakai Base UI (`@base-ui/react`, bukan Radix) supaya fokus dan Escape benar. Gaya tetap token Pantau AC, bukan tema netral shadcn. File `components.json` mencatat setup itu.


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
- Card header lebih rapat; judul section 15-16px/600, deskripsi 12px. Angka KPI text-lg/xl tetapi tidak menambah tinggi kartu secara tidak perlu; tile ikon 32px, label 11-12px, keterangan 2-3 kata, sama tinggi dalam satu baris.
- Tabel memakai header 40px dan baris sekitar 40px; area tabel dibatasi tinggi dengan scroll internal. Pagination tetap terlihat di luar area scroll.
- Hindari shadow dekoratif. Gunakan border lembut dan perbedaan surface untuk membentuk hierarchy.
- Semua halaman memakai satu pola PageHeader, Card, Button, Badge, Field, Alert, Table, Modal/Drawer. Hindari utility class yang membuat varian komponen baru tanpa alasan.
- Desktop dan mobile berbagi struktur informasi yang sama. Navigasi boleh berbeda bentuk, tetapi tujuan dan aturan akses harus sama.
- Warna cream harus tetap terlihat sebagai identitas walau accent custom diubah. Accent custom hanya menggantikan steel sesuai mekanisme branding yang ada.

### Aturan perubahan aman

Redesign total dan rombak layout dikerjakan sekaligus dalam satu PR ke development (keputusan 15 Des 2026), dengan kontrak visual dan layout di atas berlaku sama untuk semua halaman. Perubahan UI tidak boleh mengubah route, search params, loader/server function, schema, API call, event handler, role check, atau rumus data. Verifikasi akhir: typecheck, lint, auth invariant, unit/integration tests, dan build tanpa migrasi database.