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

IBM Plex Sans 400/500/600/700 untuk teks (700 wajib dimuat di `__root.tsx`). Alasan: terbaca di lapangan, karakter industri, bukan font bawaan model. IBM Plex Mono hanya untuk nomor unit (CN) dan angka HM, supaya angka tidak tertukar dengan teks. Skala: judul halaman 22-26px/700, judul section 15px/600, body 13-14px, meta 12px, teks mikro minimal 11px. Teks panjang pada preview kartu maksimal 2 baris dengan rincian lengkap saat diketuk. Tabel menampilkan teks utuh; gulir horizontal hanya dalam wadah tabel. Satu-satunya pengecualian 10px adalah sumbu grafik di HP. Tidak ada eyebrow berbahasa Inggris; istilah konsisten Bahasa Indonesia: Unduh/Impor, Ubah, Lihat saja, super admin.

## Radius dan jarak

Skala tetap: badge `rounded-md`; kontrol (tombol, isian, select, textarea, segmen) `rounded-lg`; panel kecil (popover, dropdown, alert, toast, tabs) `rounded-xl`; kartu, panel besar dan dialog `rounded-2xl`. Tidak ada override radius di CSS per halaman. Tidak ada bentuk pil kecuali avatar, titik status, chip online dan reaksi chat. Flat: border lembut membentuk hierarchy di atas canvas cream dan kartu putih; tidak ada shadow dekoratif dan tidak ada hover lift kartu. Shadow hanya untuk overlay (dialog, popover, dropdown, toast). Tombol utama 36px (`h-9`, teks 13-14px, padding horizontal 12px); tombol kecil/aksi baris 32px (`h-8`, teks 13px, padding 10px); ikon saja 36/32px. Footer form/modal di HP tetap 40px untuk sentuh dan sama lebar. Isian/select/combobox 40px di HP (huruf 16px anti-zoom iOS) dan 36px mulai `md` (huruf 13px). Padding kartu 12px di HP / 16px desktop; jarak antarkelompok 12-16px, di dalam grup 8-12px.

## Navigasi

Breakpoint navigasi 1024px (`lg`). Mulai 1024px: rail steel solid selebar 96px di kiri dengan label menu penuh tidak terpotong ("Kebutuhan Part" tampil dua baris) dan topbar terang (`bg-card`, `border-b`) di atas workspace cream; pencarian di kiri-tengah topbar, aksi kanan berkelompok rapi. Di bawah 1024px (HP dan tablet): header steel solid dan menu pindah ke bar bawah: tamu Hari ini, Daftar, Tren, HM, Lainnya; admin Hari ini, Catat, Daftar, Tren, Lainnya. Chat menjadi item pertama di menu Lainnya (dengan indikator pesan belum dibaca); HM admin tetap tersedia di Lainnya. Catat sama persis dengan menu lain (ikon+label, aktif latar soft teks steel bold) dan bukan tombol primer terisi steel. Lainnya membuka daftar halaman sisanya. Masuk admin/Keluar tetap di header. Bar bawah memakai jarak aman layar (safe-area) dan konten diberi ruang bawah agar tidak tertutup; dialog dan lembar bawah tampil di atas bar. Tidak ada menu yang terpotong. Desktop dan HP berbagi struktur informasi yang sama; bentuk navigasi boleh berbeda, tujuan dan aturan akses sama.

## Tabel dan detail

Tabel data memakai kotak gulir berbatas selebar wadahnya: sel 13px, header 11px semibold setinggi 36px berlatar soft dan sticky, baris 36-40px, zebra halus, hover latar soft, angka tabular (`tabular-nums`) rata kanan untuk kolom angka, CN mono, teks sel utuh, boleh membungkus; kolom kode dan angka tidak terpotong, badge tidak membungkus, jumlah baris selalu tampil. Kolom kurang penting disembunyikan bertahap di `md`/`lg`/`xl`; `min-width` hanya selebar kolom yang tampil dan gulir horizontal hanya di dalam wadah tabel. Kolom aksi menempel kanan berlatar kartu saat tabel digulir horizontal (kelas `table-sticky-action` atau `meta.sticky` pada DataTable). Footer tabel: jumlah dan pagination satu baris, di HP bertumpuk. Pagination berada di luar area scroll dan selalu terlihat (bukan tombol Tampilkan lagi di dalam scroll). Kotak cari menempel di bawah header. Di HP tabel lebar menjadi list dua tingkat: kiri judul+meta, kanan angka kunci + badge, aksi di baris bawah sama lebar. Kartu part: rel status 4px di kiri, baris atas CN mono + badge pendek tidak membungkus (Aman/Siapkan/Segera/Lewat, teks penuh di title/aria-label), komponen 15px clamp 2 baris + title, Sisa HM besar 22-24px tabular (merah bila negatif; Segera oranye gelap, Siapkan amber, Aman hijau), grid meta 3 kolom (Sisa hari, Jadwal, Umur pakai), footer Lihat/Ubah kecil sama lebar. Grid kartu part 1 kolom <640px, 2 kolom 640-1023px, 3 kolom 1024-1535px, 4 kolom ≥1536px; grid KPI 2 kolom di HP dan 4 kolom mulai 1024px. Kartu memakai lebar track stabil; tinggi per baris mengikuti isi, bukan tinggi maksimum seluruh daftar. Site tanpa data tidak meniru tinggi site berisi data. Tombol aksi satu grup mengisi baris dengan lebar sama. Detail tambahan dibuka di dialog (layar lebar) atau lembar bawah (HP), bukan kartu yang memanjang.

## Dropdown dan form

Dropdown/select/combobox: trigger 40px di HP / 36px desktop `rounded-lg` border field, isi popover `rounded-xl` border + shadow overlay dengan lebar maksimum selebar layar, item 36px (`min-h-9`) teks truncate + `title`, sorotan latar soft, centang untuk yang terpilih, pencarian sticky bila ada, keadaan kosong berteks jelas, dan keyboard berfungsi penuh. Form: label 13px, input 40px HP / 36px desktop `rounded-lg` border field, helper 12px, error di bawah field, fokus ring steel terlihat, field wajib bertanda; grid form 1 kolom HP dan 2 kolom mulai 640px untuk field pendek, footer sticky simetris. Tabs 36px teks 13px; switch dan radio target minimal 36px; pagination dan page-controls teks 13px.

## Tombol

Satu sistem (`src/lib/button-style.ts`, `src/components/ui/button.tsx`). Ukuran `default` 36px (padding horizontal 12px, teks 13-14px), `sm` 32px (padding 10px, teks 13px) untuk aksi di baris daftar (Lihat/Ubah/Detail, selalu ikon + teks, sama di HP dan desktop), `icon`/`iconSm` persegi 36/32px. Footer form/modal HP menaikkan tombol ke 40px sama lebar. Label tombol pendek (Tambah, Unduh, Impor, Filter, Atur ulang, Lihat, Ubah, Simpan, Batal, Hapus, Cetak, Monitoring, Detail), hindari >18 karakter; penjelasan panjang pindah ke deskripsi/tooltip/aria-label. Teks tombol tidak terpotong (`whitespace-nowrap` + label pendek). jangan override ukuran huruf per tombol supaya satu grup tombol selalu sama. Sudut rounded-lg, fokus terlihat 2px, nonaktif 50% dengan kursor not-allowed. Hapus di form/dialog memakai `dangerSoft` (latar merah lembut berbingkai), konfirmasi akhir memakai `danger`.
- Primer (isi steel, teks putih): satu per grup aksi, untuk aksi utama seperti Simpan, Masuk, Tambah, dan selalu paling kanan/paling akhir dalam grupnya. Menu Catat bukan primer.
- Sekunder (border steel, latar kartu putih, teks steel): Batal, Ubah, Unduh, Impor. Filter aktif memakai aria-pressed dengan latar soft + border steel. Ghost tanpa border. Sukses/ok hanya untuk keadaan berhasil, bukan tombol umum.
- Ghost: Tutup, Semua indikator, tautan aksi ringan.
- Bahaya: isi merah hanya untuk Hapus di dialog konfirmasi. Pintu masuk hapus di form/dialog berupa tombol `dangerSoft` berbingkai; teks merah polos hanya untuk ikon hapus di header chat.
- Aksi baris (Lihat/Ubah) di semua daftar, kartu dan tabel memakai `RowAction` (`src/components/row-action.tsx`): tombol sekunder 32px, ikon + teks pendek "Lihat" / "Ubah" / "Selesai" / "Atur ulang" / "Lainnya", sama di HP dan desktop. Tidak ada versi ikon saja per halaman.
- Aksi di header halaman ukuran utama 36px dalam grup simetris; chip header 32px.
- Saat menyimpan: spinner + "Menyimpan…" (prop opsional `loading` pada Button, atau spinner manual setara), tombol terkunci supaya tidak terkirim dua kali.
- Pilihan jenis catatan memakai segmented control (radio) selebar wadah dengan segmen sama lebar; tabs sama.
- PageHeader: judul 22-26px + deskripsi singkat kiri, grup aksi kanan sejajar dengan primer paling akhir; di HP aksi turun jadi grid sama lebar di bawah judul, tanpa tombol yatim selebar aneh (satu tombol selebar penuh, dua tombol berbagi rata).
- Toolbar daftar/tabel (`Toolbar`): cari selebar penuh di HP, baris berikutnya filter+aksi sel sama besar mengisi lebar; mulai sm cari berbagi baris dengan grid kontrol sel sama (`auto-cols-fr`). Select/dropdown/button selalu selebar selnya, tidak ada celah kosong di tengah/kanan. Chip filter aktif (`ChipRow`) satu baris gulir horizontal.
- Footer form (`FormActions`), modal/drawer/sheet, dan kartu (`CardActions`/`CardFooter`/`ListRow`): sekunder/Batal dulu, primer/Ubah akhir, urutan Lihat kiri Ubah kanan; di HP/tablet tombol sama besar mengisi lebar wadahnya (grid 2 kolom, tunggal penuh); mulai lg tombol maks 8rem, grup rata kanan, tombol tunggal di tengah barisnya (simetris kiri-kanan, tidak ada ruang kosong kiri dan tidak meregang selebar card). Di HP footer form sticky di bawah, tombol 40px; aksi kartu 32px.
- Form memakai kartu section (`SectionCard`: header judul+keterangan, body) dan `FormGrid` dua kolom mulai sm untuk field pendek, satu kolom HP.
- Modal/drawer: header tetap (judul 15px clamp 2 baris), body gulir, footer tetap simetris sama lebar. Empty state tengah ringkas dengan ikon, judul, keterangan, dan aksi pemulihan sama lebar.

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

Grafik analitik memakai Chart.js melalui `AnalyticsChart` (`src/components/ui/chart.tsx`); sumbu bulan pendek, label adaptif, tooltip dan rincian data tetap tersedia.


## Arah visual compact (UI refresh 2026-12)

Keputusan rombak UI: compact, palet cream, cakupan seluruh aplikasi, balanced density. Aturan di bawah menyempurnakan aturan sebelumnya dan menjadi acuan saat komponen/halaman dimigrasikan.

- Canvas cream tetap dominan; steel/navy adalah aksen dan navigasi, bukan latar besar di seluruh halaman.
- Kurangi padding kartu default menjadi 12px mobile dan 16px desktop. Jarak antarkelompok 12–16px; jarak di dalam grup 8–12px.
- Tombol utama 36px dan aksi baris 32px; footer form/modal HP tetap 40px sama lebar agar mudah disentuh.
- Card header lebih rapat; judul section 15px/600 clamp 2 baris, deskripsi 12px clamp 2 baris. Angka KPI besar tetapi tidak menambah tinggi kartu secara tidak perlu; tile ikon 32px, label 1-2 kata, keterangan maksimal ±3 kata, sama tinggi dan sama lebar dalam satu grid.
- Tabel memakai sel 13px, header 11px/36px, baris 36-40px; area tabel dibatasi tinggi dengan scroll internal dan lebar menyesuaikan wadah. Pagination tetap terlihat di luar area scroll.
- Hindari shadow dekoratif. Gunakan border lembut dan perbedaan surface untuk membentuk hierarchy.
- Semua halaman memakai satu pola PageHeader, Card, Button, Badge, Field, Alert, Table, Modal/Drawer. Hindari utility class yang membuat varian komponen baru tanpa alasan.
- Desktop dan mobile berbagi struktur informasi yang sama. Navigasi boleh berbeda bentuk, tetapi tujuan dan aturan akses harus sama.
- Warna cream harus tetap terlihat sebagai identitas walau accent custom diubah. Accent custom hanya menggantikan steel sesuai mekanisme branding yang ada.

## Responsif semua layar

Uji lebar 320, 390, 768, 1024, 1280, dan 1440px: tidak ada gulir horizontal halaman, teks tombol tidak terpotong, kartu dalam satu grid sama tinggi/lebar, dropdown tidak keluar layar, dan label bar bawah tidak terpotong di 320px. Rail desktop label penuh (dua baris bila perlu) dan topbar simetris; Catat tetap sama dengan menu lain. Informasi monitoring penting tampil jelas: badge status berwarna token + ikon + teks pendek, angka lewat/negatif merah.

### Aturan perubahan aman

Redesign total dan rombak layout dikerjakan sekaligus dalam satu PR ke development (keputusan 15 Des 2026), dengan kontrak visual dan layout di atas berlaku sama untuk semua halaman. Perubahan UI tidak boleh mengubah route, search params, loader/server function, schema, API call, event handler, role check, atau rumus data. Verifikasi akhir: typecheck, lint, auth invariant, unit/integration tests, dan build tanpa migrasi database.
## Seragam audit 15 Des 2026 (malam 3)

- Pagination satu gaya `PageControls` di semua halaman, pilihan baris seragam [10, 20, 50]; footer `border-t px-3 py-2.5`. Tombol "Lagi n" hanya pencarian global/TableFrame dan tidak selebar penuh.
- Ikon wajib: Unduh/Tampil/Semua `Download`, Template `FileDown`, Impor `Upload`, Cetak `Printer` (`size-4 shrink-0`).
- Tombol tunggal tidak `w-full` kecuali footer form/modal dan aksi utama auth. Grup Excel/aksi flex-wrap lebar alami; di HP grid 2 kolom sama lebar; tombol ganjil terakhir di grup aksi kartu/indikator span penuh, footer form/modal tetap setengah.
- Toolbar: field dan tombol sama tinggi 40px HP / 36px mulai `md`; filter toolbar tanpa label atas (aria-label).
- Badge pendek, berwarna, inline (`w-fit`), tidak memanjang selebar kartu. `RoleBadge` satu komponen: Super admin danger, Admin site warning, Lihat semua steel, Lihat saja soft steel. Badge peringatan kartu (Lewat X hari, Cek rata-rata) badge inline kecil, bukan strip penuh. Alert selebar penuh sama card lain (`w-full`), bukan `w-fit` menyempit.
- Popup: AlertDialog struktur sama Modal (header bergaris, deskripsi 12px, footer `DialogFooter` grid sama lebar). Popover padding `p-2`, radius `rounded-xl`. Pemilih site cukup lebar, nama site utuh di baris atas, RoleBadge kecil (10px) di bawah nama, centang di kanan tengah.
- Teks penting tidak di-clamp di HP: deskripsi halaman, judul/meta SectionCard/ListRow, chip header wrap utuh tanpa ellipsis.
- Hitungan: persen umur pakai >100% benar (lewat target), teks tidak di-cap dan berwarna merah + label "lewat target", bar di-cap 100%. Lifetime riwayat HM mundur/tanggal tidak maju = null dan tidak dirata-rata. Sisa HM ekspor bertanda negatif seperti kartu; status/plan engine tetap clamp paritas Excel. SPO 0 = belum ada target. Estimasi basi menampilkan umur data HM; HM mundur tampil "perlu dicek".

## Kepadatan & popup seragam 15 Des 2026 (malam 4)

- Card/KPI/ListRow/SectionCard padat: padding 12px HP, tanpa tinggi kosong; KPI tile ikon 28px, angka 22px. Grid KPI 2 kolom HP, 4 kolom lg; kartu ganjil terakhir span penuh di <md dengan isi horizontal (KPI `wide`), kembali satu sel mulai md.
- Popup menu satu gaya card: header judul + keterangan pendek, item tile ikon + judul + deskripsi + chevron, padding 12px, radius sama. Notifikasi dan pencarian lebar sama, inset kiri-kanan simetris di HP, posisi sama di bawah topbar. Menu akun dan Lainnya gaya yang sama.
- Modal/Drawer/Dialog/Sheet/AlertDialog: header tombol tutup ikon X konsisten (aria-label "Tutup"), footer grid 2 kolom sama lebar berbingkai (sekunder putih, primer steel; tidak ada teks telanjang di samping tombol penuh), satu aksi tutup saja (footer tidak menduplikasi "Tutup" bila header sudah punya X).
- Popup detail: fakta pendek mengisi baris sesuai lebar isi popup, tanpa ruang kosong yang tidak perlu. Mekanik, jenis pekerjaan panjang, dan catatan memakai satu baris penuh; daftar rincian memakai card selebar popup dengan tinggi mengikuti isi. Tidak ada nama terpotong, dan metrik tetap compact.
- Toolbar filter simetris: HP cari selebar penuh baris pertama, baris berikutnya grid 2 kolom sama lebar dan sama tinggi; mulai lg search fleksibel, kontrol maks 14rem grup kanan; tidak ada tombol bertumpuk di kanan dengan ruang kosong di kiri.
- Ikon status part: `StatusTile`, ikon putih di tengah tile berwarna status; bukan kotak warna terpisah dari ikon.
- Chip header padat selebar isinya (tinggi sama dengan tombol 36px di sebelahnya), bukan kotak lebar kosong; di HP chip selebar isi dan tombol di sebelahnya mengisi sisa baris, chip panjang (>28 karakter) bertumpuk penuh di HP (aksi sesudahnya ikut penuh). Mulai sm sel aksi maks 12rem grup kanan, chip/badge menyusut selebar teks di dalam selnya. Tombol header tunggal penuh di HP, dibatasi 12rem mulai sm agar tidak meregang selebar desktop. Pagination simetris: pilihan baris kiri, navigasi halaman kanan.
- Info card: grid padat 2 kolom tile label + nilai; tanggal/angka tidak terpotong.

## Audit desktop+mobile 16 Des 2026

- Aturan cap tombol HP vs desktop (16 Des 2026, screenshot desktop Enggi): HP/tablet setiap baris kontrol mengisi lebar penuh dengan sel sama besar, tunggal penuh. Mulai lg tombol card/tabel/footer maks 8rem grup rata kanan, tombol tunggal di tengah (simetris, tanpa ruang kosong kiri); segmented, ExcelBar, dan aksi SectionCard/header maks 12rem per tombol grup kanan; toolbar kontrol maks 14rem dengan search fleksibel. Jangan tombol kecil sendirian di kiri.
- FormActions: grid 2 sama besar, sticky sampai lg (nav bawah), statis mulai lg.
- Modal menjadi Dialog mulai md (768px), Drawer hanya di bawah md.
- KPI nilai/label/hint tidak truncate: break-words, hint line-clamp-2; varian `wide` horizontal untuk kartu span.
- BentoGrid default grid-cols-2 lg:grid-cols-4; ganjil terakhir span penuh <md.
- Popup pencarian desktop 24rem sama notifikasi. TableFrame footer grid 2 sel sama (info + Lagi selebar sel). Kolom aksi tabel hanya selebar kebutuhan (`w-px`), tombolnya sama besar mengisi kolom, kolom lain berbagi sisa lebar.
- KPI padat: label atas, angka langsung di bawahnya dengan satuan dan hint menempel sesudah angka (`12 part · Mendatang + lewat`, membungkus ke bawah angka bila sempit), tidak ada hint terdampar di kanan dengan tengah kosong dan tidak ada ruang kosong vertikal di tengah card. Varian wide: grup label kiri, grup angka+hint kanan (hint di bawah angka).
- SectionCard actions dan ExcelBar: sel sama besar mengisi baris, tunggal penuh di HP.
- Meter PartCard dibatasi lg:max-w-96, padding footer sejajar isi (px-3.5 sm).

## Fase A komponen sistem 16 Des 2026 (audit menyeluruh)

- Berlaku di komponen bersama (`KpiCard`, `PageHeader`/`HeaderChip`, `SectionCard`, `FormActions`, `CardActions`, `CardFooter`, `ListRow`, footer Dialog/Drawer/Sheet, `ExcelBar`, `EmptyState`), jadi semua halaman ikut tanpa ubah route/logika.
- Tombol tunggal: HP/tablet mengisi penuh; mulai lg maks 8rem di tengah baris footer/aksi (kiri-kanan sama), grup 2+ tetap rata kanan sama besar. Empty state aksi di tengah mulai lg. Header/SectionCard/Toolbar tunggal tetap grup kanan karena judul/search di kiri menyeimbangkannya.
- Card/empty padat: KPI padding vertikal 10px, empty state py 16px HP/20px desktop, ikon 36px, footer card/ListRow pt 8px. Tidak ada tinggi kosong tambahan; teks tidak terpotong (wrap/clamp-2 hint KPI).

## Rombak tipografi dan teks 23 Des 2026 (menggantikan ukuran lama di atas)

- Navigasi desktop: rail ikon saja 68px, target persegi 48px, tooltip tertunda 500ms. Menu Lainnya tetap floating. Kontrol satu tinggi mengikuti tombol toolbar/popup yang lebih kecil: 2,25rem di HP, 2rem mulai md.
- Satu skala huruf px tetap di `src/styles.css`: judul halaman 22-26px/700, judul section/popup 15px/600, isi 13px/1,5, isi panjang (chat, Panduan) 14px, meta/deskripsi 12px, mikro/legenda/sumbu 11px sebagai lantai mutlak. Label penting tidak di bawah 12px dan tidak terpotong diam-diam; teks penuh tampil, bukan hanya di tooltip.
- Tanpa eyebrow yang mengulang judul. Judul menyebut apa, deskripsi satu kalimat menyebut cakupan atau periode, catatan panel menyebut cara baca, legenda menyebut label dan angka. Setiap angka menyebut benda yang dihitung, satuan, dan periode bila memengaruhi arti.
- Kartu sebaris sama tinggi dan lebar, isi mengisi ruang, footer simetris. Popup: header judul + ikon X, footer sama lebar dan tinggi. Legenda grafik di bawah grafik, skala absolut kecuali dilabeli proporsi.
- Gerak hanya untuk perubahan keadaan (popup, fokus, hover warna). Data, grafik, dan angka tidak dianimasikan. `prefers-reduced-motion` mematikan animasi.

## Satu sistem komponen 23 Des 2026 (sore)

- Tabel satu gaya Master Daftar unit di semua halaman: header 11px/600 latar soft sticky, sel 13px padding sama, zebra+hover sama, chevron sempit w-10, pagination "Baris", empty satu pola. Aturan bersama di `src/styles.css` (Satu sistem komponen) menang atas utility per halaman; Panduan tidak lagi memakai `lib/table-style.ts`.
- Popup satu pola: header judul 15px + X, body satu-satunya scroll, footer sticky di dasar body selalu terlihat, tombol sama lebar/tinggi, overlay satu tingkat, tinggi maks 90dvh. Lainnya floating dan sidebar icon-only tidak berubah.
- Card satu shell rounded-2xl border-line bg-card, padding rapat px-2.5/py-2 (sm:px-3), tile dalam `fact-tile` rounded-xl border-line bg-soft/50 px-2.5 py-1.5, gap antar-card 2, tanpa spacer/min-height kosong, empty state py-2.5. Compact: tanpa area kosong di dalam/luar card.
- Teks singkat jelas, bukan kalimat panjang: label menyebut objek+satuan, keterangan satu frasa, tanpa mengulang judul/tile.

## Badge, tabel, popup seragam 23 Des 2026 (malam, menggantikan aturan badge/popover lama)

- Badge satu ukuran di mana pun (status, peran termasuk `RoleBadge size="sm"`, chat, tabel, popup): tinggi tetap 20px, px-1.5, py-0, huruf 11px/600 leading-none, rounded-md, satu baris nowrap + truncate, ikon 12px. Ditegakkan CSS global `[data-slot="badge"]` tanpa layer di `src/styles.css`; utility lokal tidak boleh mengubah ukuran badge. Lebar mengikuti teks singkatnya.
- Label badge status singkat: Aman / Siapkan part / Segera siapkan / Perbarui HM / Lewat target HM. Band jadwal tidak di badge; tampil di legenda, KPI hint, title, dan aria-label dengan format label penuh `Aman · >2 bulan`, `Siapkan part · 1–2 bulan`, `Segera siapkan · ≤1 bulan`, Perbarui HM, Lewat target HM. Sumber tunggal `src/lib/status-label.ts` (`STATUS_SHORT_LABEL`, `STATUS_LABEL`, urutan baku `STATUS_ORDER`); legenda viz memakai label penuh yang sama.
- Tabel: header `thead th` satu baris nowrap, tinggi tetap 2,2rem, padding sama; sel `tbody td` padding sama, zebra/hover/border sama; header baris `tbody th` (Panduan) 13px semibold rata atas padding sama sel; kolom terakhir termasuk chevron padding-inline sama kolom lain. Badge di tabel nowrap satu baris.
- Popup/card: card satu shell rounded-2xl border-line bg-card; popover/dialog/select rounded-2xl border-line bg-card. Tile fakta popup/card satu pola class `fact-tile` (atau `data-slot="fact-tile"`) pada pembungkus `dt`+`dd`: rounded-xl border-line bg-soft/50 px-2.5 py-1.5, `dt` 11px muted, `dd` 13px semibold tabular. Tanpa utility tile tambahan per halaman.
- Sidebar icon-only dan menu Lainnya floating tidak berubah (Lainnya tetap rounded-xl); pengecualian itu eksplisit di CSS popover. Teks tetap singkat jelas, bukan kalimat panjang; compact tanpa area kosong.

### Penyempurnaan audit 24 Desember (snapshot PR #166)
Pertahankan komponen, palet, alur, dan navigasi existing. Fokus: status Semua site lima kolom desktop; satu site menjadi ringkasan horizontal; form Catat mengikuti isi dan aksi simpan di atas nav ponsel; dashboard HP menampilkan tindak lanjut sebelum rekap sekunder; Daftar Part dan HM mencari lebih awal, status memakai card ringkas, Excel tersedia dari satu menu. Aktual dan estimasi HM diberi konteks waktu berbeda tanpa mengubah engine. Label, count part belum berstatus, keterangan kebutuhan serta aset merek diperjelas; tidak mengubah role, database, rumus, ekspor atau main.

### Bento Grid responsif — audit development 24 Desember 2026
- Gunakan `BentoGrid` (`metrics`, `status`, `split`, `workspace`, `collection`) untuk kelompok sejenis. Gap satu token; workspace 12 kolom desktop; kelompok status lima kartu 3+2 di layar <520px, 5 kolom jika cukup lebar. KPI biasa 2 kolom mobile dan 4 desktop, dengan 2/3 mengikuti isi. Panel yang berbeda jumlah data menggunakan tinggi natural, tidak dipaksa tinggi kartu tetangga.
- Gunakan token interaktif `--ui-hover`, `--ui-selected` dan `--ui-hover-border` yang diturunkan dari aksen site. Selected punya outline inset tetap (tanpa perubahan ukuran); hover dan selected berbeda. Status, peran, dan ikon tetap memakai warna semantiknya, bukan latar selected.
- Jangan potong label filter, angka dan satuan. Mobile sempit: kurangi jumlah kolom, pendekkan label tanpa mengubah artinya, hindari chip yang mengulang isi dropdown. Kontrol tetap 36px di mobile dan 32px desktop. Kartu daftar/popup mengikuti isi. Bar simpan Catat berada di alur form, tidak menutupi data. Popup drawer/dialog punya satu scroll body dan footer terlihat; konfirmasi hanya ketika penutupan tidak disengaja akan membuang draf yang berubah.

## Menu aksi ringkas (25 Des 2026)

- Popup aksi singkat (Excel, aksi chat, reaksi) memakai `ActionPopoverContent` / `ActionPopoverItem`: lebar mengikuti item terpanjang, dibatasi layar; baris 36px HP / 32px desktop, lebar sama, ikon dan teks rata kiri. Tidak ada grid tombol layout halaman di dalam popup, panel kosong di kiri, atau border kartu di setiap aksi. Popup profil memakai baris aksi yang sama; panel informasi/search/tanggal tetap mengikuti kebutuhan isi.
- Select pendek mengikuti lebar trigger atau pilihan terpanjang, tanpa lebar minimum 15rem yang membuat menu angka terlalu lebar. Pilihan panjang dapat membungkus di dalam batas viewport; scroll internal tetap tersedia.

## Tinggi card independen (25 Des 2026)

- Card, SectionCard, Panel, ListRow, kartu part, backlog, master dan site selalu mengikuti tinggi isi (`h-auto`); grid konten `items-start`. Dilarang aturan global `height:100%` pada anak BentoGrid, termasuk jika utility `h-auto` ada. Kartu tetangga yang lebih tinggi tidak boleh meregangkan card pendek.
- Hanya KPI/status yang sejenis, kontrol satu baris, atau workspace terikat viewport (mis. percakapan chat) boleh rata tinggi. Jangan pakai `flex-1`, `mt-auto`, `auto-rows-fr` untuk mengisi ruang kosong di kartu data/list; footer mengikuti konten, chart punya tinggi plot sendiri.
- Uji kondisi jumlah data tidak sama, kosong, halaman terakhir, dan teks panjang; ukur gap dari konten terakhir ke footer dan batas kartu di desktop serta mobile.

## Warna badge semantik (28 Des 2026)
- Badge tetap 20px, ukuran dan radius tidak berubah. Semua badge memakai palet tetap `badge-tone-*`, permukaan solid dan border berbeda; warna tidak ikut accent site sehingga tidak menyatu saat hover/terpilih. Rasio kontras teks minimal 4,5:1 pada palet terang dan gelap.
- Hijau untuk aktif/selesai/tersedia; emas untuk persiapan/menunggu; oranye untuk perlu perhatian atau segera; merah untuk gagal/breakdown, merah tua untuk lewat batas; ungu untuk HM; biru untuk informasi, biru muda untuk proses/pengiriman; indigo untuk jadwal; teal untuk aksi penggantian dan admin site; slate/batu untuk riwayat/nonaktif; magenta untuk super admin. Kategori PS memakai warna terpisah, GOH/PI dan breakdown mengikuti jenis pekerjaan. Label chat kustom tetap pilihan pengguna. Badge notifikasi tindakan amber dan pesan belum dibaca biru solid.
- Teks tetap menentukan arti, bukan warna semata. Jangan menambah paragraf, mengubah ukuran kontrol, atau menyamarkan status gagal sebagai berhasil. Warna pada kategori bukan penilaian risiko.

## Dimensi kartu responsif (28 Des 2026)
- Kumpulan kartu sejenis memakai grid track stabil (auto-fill, bukan flex-grow, auto-fit, masonry) dan baris seragam. Filter/pagination dengan 1 atau beberapa hasil tidak mengubah lebar kartu. Jangan paksa sisa kartu melebar demi mengisi baris.
- Preview judul dan meta dibatasi dengan anggaran baris tetap; detail lengkap tetap pada popup. Angka HM, satuan, status, dan kontrol tidak dipotong. Kartu aktif/riwayat dan panel grafik/form yang fungsinya berbeda tidak dipaksa tinggi sama.
- Di popup, grid facts dan ringkasan memakai lebar dan tinggi seimbang; nilai panjang tetap dapat digulir/fokus keyboard, tidak hilang. Catatan bebas dan form tetap tinggi natural; body popup dapat digulir sampai akhir.

## Tata letak filter dan daftar ringkas (28 Des 2026)
- Pada panel dengan daftar, filter dan pagination berada dalam satu kelompok kontrol di kanan header, sebelum isi. Pada ruang sempit kontrol turun dan memenuhi lebar tanpa memperbesar tinggi tombol. Pencarian popup dan pagination dikelompokkan di atas daftar; isi tetap dapat digulir.
- Metrik ringkasan tidak menjadi kolom di sebelah filter. Kontrol Pasca-Service memakai empat metrik sejajar dengan empat track kartu desktop; Validasi data memakai ringkasan hitungan di header, bukan dua tile lebar yang menyisakan ruang kosong.
- Daftar ringkas empat/lima/enam item memakai track terencana sesuai kapasitas halaman: empat, lima, atau tiga kolom (enam item dua baris). Track responsif tidak berubah saat data difilter, judul panjang, atau halaman terakhir tidak penuh. Jangan menarik satu kartu untuk mengisi sisa baris.
- Input terakhir: tanggal dan angka HM berada pada satu baris terpisah dari jenis pekerjaan; semua kode unit dan badge sejajar, detail masih dapat dibuka.

- Judul kartu dan badge memakai satu baris flex yang boleh membungkus. Clamp hanya teks, bukan badge atau komponen di dalam judul; badge permit karyawan berada di baris khusus 20px. Filter dan pagination panel memakai ukuran kontrol tetap dan ukuran halaman berlabel /hlm; satu baris bila muat, dua baris sejajar jika panel sempit.

- Lima kartu status tetap memakai 3+2 di mobile, lima kolom di layar lebar; baris penuh seimbang, ukuran tidak bergantung angka/teks. Fakta ringkasan di popup mengisi baris sesuai jumlah bidang tetap (bukan jumlah hasil filter), sedangkan grid daftar/pagination mempertahankan lebar track pada halaman parsial.

- Info record: Tanggal ganti (pemasangan part yang sedang dibaca) dan HM ganti harus tampak di Daftar Part, kartu, ringkasan tindak lanjut, serta rincian grafik; pisahkan tanggal HM terakhir dan perkiraan ganti berikutnya. Tanggal/angka vital jangan bergantung pada hover atau terpotong clamp. Tabel agregat mempertahankan seluruh angka yang menyusun total, termasuk di layar kecil. Metadata sensitif Karyawan tetap hanya untuk admin yang berhak.

- Paginasi koleksi kartu mengikuti jumlah track grid yang benar-benar terbentuk pada ukuran layar/kontainer. Pilihan jumlah kartu dibulatkan ke kelipatan kolom (mis. 10 → 12 untuk 4 kolom), sehingga baris penuh ketika masih ada data berikutnya. Angka di kontrol dan rentang halaman adalah jumlah aktual, bukan angka sebelum pembulatan. Halaman terakhir boleh parsial; jangan menggandakan data, menambah placeholder, atau memperlebar kartu sisa. Tabel/list satu kolom mempertahankan paginasi biasa.

## Alur hasil audit TEST SITE (28 Des 2026)
- Master Kategori site aktif adalah sumber pilihan. Cocokkan identitas persis dulu, normalisasi spasi/huruf dan alias eksplisit hanya bila unik; jangan membuat kategori baru dari salah eja atau mencocokkan kategori generik sebelum kategori tipe alat yang lebih spesifik. Acuan HM/hari 0 berarti acuan belum tersedia; jangan membuat perkiraan HM palsu. Koreksi ejaan master melalui tindakan admin dan jaga FK serta bukti/riwayat.
- Pencarian jenis pekerjaan mendukung singkatan PS1–PS4 / GOH / PI. Alias impor harus menjadi nama master site yang tepat. Pratinjau dan transaksi memvalidasi ulang; baris valid saja hanya boleh dipilih eksplisit, bukan skip diam-diam. File beda site, identitas/HM konflik tetap diblokir.
- PS tetap kelipatan HM nominal. PS lebih tinggi yang benar-benar meliputi PS terlewat harus memiliki bukti Catat yang cocok dan alasan, lalu verifikasi; jadwal awal tetap disimpan, realisasi dihitung sekali. Bukan HM aktual +250 dan bukan lompatan otomatis.
- Catat penggantian dapat menawarkan penutupan backlog unit/part yang sama dengan ID catatan ganti yang tepat; pengguna memilih dan mengonfirmasi. Kebutuhan part yang belum dikerjakan adalah backlog, bukan catatan ganti. Format tanggal WITA, target mengikuti tanggal dibutuhkan sampai diubah, riwayat tertutup dilindungi.
- Sesudah mutasi, invalidasi sinkron parent snapshot dan loader terkait, tunggu daftar lokal jika ada. Toast sukses sesudah data siap; gagal sinkron dibedakan dari gagal menyimpan, tidak menyarankan pengulangan write. Chat default site aktif dengan ruang Umum eksplisit. Identitas/status Karyawan global, keanggotaan/biodata per-site.
- Checklist site baru mengikuti data sumber (kategori, part, pekerjaan, unit, mekanik aktif, HM dan catatan ganti aktual), bukan menciptakan catatan fiktif. Hilang setelah lengkap, tersedia panduan untuk langkah operasional berikutnya.

### Komponen senada (30 Des 2026)
- Semua pilihan ganda Section, jenis pekerjaan dan mekanik menggunakan `MultiPicker`: pencarian, centang dalam dropdown, seleksi tersimpan di trigger (`nama +N`), Atur ulang/Selesai. Nilai lama yang tidak ada di daftar aktif tetap terlihat dan dapat dilepas, bukan hilang otomatis. Catat menggunakan kontrak nama lama; Planning menggunakan identitas karyawan per-site.
- Pilihan tunggal singkat memakai `SelectField`, yang panjang memakai `Combobox`; keduanya berbagi token trigger, menu, tinggi dan warna opsi. Kalender tetap `DatePicker` (opsional `clearable`), bukan native select atau tombol tanggal khusus halaman. Form menggunakan `Input`, `Textarea`, `Checkbox`, `Field` dan `FormGrid` bersama. Pilihan tunggal/jamak berbeda hanya sesuai fungsi, bukan gaya.
- Footer form, dialog, drawer, sheet, PICA dan evaluasi memakai `actionFooterClass`; 1–3 tindakan satu baris, ≥4 tindakan di mobile dua kolom rata, tindakan utama terakhir. Card dan list row berbagi `recordActionClass` dan badge memakai `BadgeGroup`. Ukuran compact tidak diperbesar. Chat composer dan kontrol khusus kalender/grafik mempertahankan perilaku khusus namun tetap memakai token warna dan kontrol bersama.
