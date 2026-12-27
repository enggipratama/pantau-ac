import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { PageHeader } from "@/components/page-header";
import { BookOpenText as PageIcon, ArrowUpRight, ClipboardList, Calculator, ShieldCheck, ListChecks, AlertTriangle, Workflow, CalendarClock, BarChart3 } from "lucide-react";
import { pageTitle } from "@/lib/page-title";

// Short reference table: no scroll box, so the header does not need to stick.
import type { ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { SectionCard, StatusBadge } from "@/components/ui";
import { CardGrid } from "@/components/viz";

export const Route = createFileRoute("/_app/panduan")({
  head: ({ matches }) => pageTitle(matches, "Panduan"),
  component: Panduan,
});

const STEPS = [
  { title: "Cek data dasar", text: "Pastikan unit, part, jenis pekerjaan, dan kategori sudah terdaftar di Data Master.", to: "/master", link: "Master" },
  { title: "Catat kejadian", text: "Di menu Catat, pilih Ganti part kalau part diganti. Pilih Catat HM kalau hanya mencatat angka HM terbaru.", to: "/input", link: "Catat" },
  { title: "Rencanakan PS", text: "Konfirmasi acuan PS dari riwayat, atur jadwal, lalu catat dan verifikasi realisasi.", to: "/planning-service", link: "Planning Service" },
  { title: "Lihat yang penting", text: "Buka Hari ini. Di sana terlihat part yang harus disiapkan, yang sudah lewat, dan data yang perlu dicek.", to: "/", link: "Hari ini" },
  { title: "Cari part", text: "Buka Daftar untuk melihat semua part. Pakai kotak cari, Status part, atau Filter lainnya supaya tidak perlu menggulir jauh.", to: "/monitoring", link: "Daftar" },
  { title: "Siapkan kebutuhan", text: "Kebutuhan Part memperkirakan penggantian pada periode dipilih, ditambah semua perkiraan yang lewat. Belum memperhitungkan stok/PO.", to: "/kebutuhan-part", link: "Kebutuhan Part" },
] as const;

const MENUS = [
  ["Hari ini", "Prioritas part, Unit per Section, PICA, evaluasi part, validasi data, dan KPI. Grafik penggantian part per kategori menghitung catatan ganti, bukan service. Klik kategori untuk melihat jenis pekerjaan; klik unit untuk membuka riwayat."],
  ["Catat", "Tempat mengisi Ganti part dan Catat HM. Menu ini hanya untuk admin."],
  ["Daftar", "Daftar Part terpasang dan riwayatnya. Daftar awal menampilkan part terpasang; filter dapat membuka riwayat."],
  ["HM", "Angka HM terakhir tiap unit dan rata-rata pemakaian HM per hari."],
  ["Lainnya", "Menu lain di HP: Planning Service, Backlog, Kebutuhan Part, Tren, Master, Karyawan, Chat, dan Panduan."],
] as const;

const PAGES = [
  ["Kebutuhan Part", "Estimasi penggantian dalam periode terpilih ditambah seluruh perkiraan lewat. Tidak menghitung stok atau PO."],
  ["Backlog", "Catatan pekerjaan yang belum selesai, dari part diminta sampai pekerjaan selesai. PIC artinya penanggung jawab."],
  ["Tren", "Jumlah catatan ganti part per bulan dan aktivitas mekanik. Berguna untuk melihat bulan paling sibuk."],
  ["Master", "Data Master: unit, part beserta target umur part (HM), jenis pekerjaan dan kategori. Pada Pekerjaan, pilih kategori sekali; hasil PS, PICA dan KPI mengikuti pengaturan tersebut."],
  ["Karyawan", "Daftar karyawan dan mekanik. Catatan ganti dan unit unik dihitung dari pekerjaan mekanik terverifikasi sepanjang riwayat. Admin dapat mengisi biodata site: tanggal lahir, umur otomatis, lokasi kerja, nomor dan Exp permit. Sisa hari permit otomatis. Plan MCU = 70 hari sebelum Exp permit. Impor Excel ditinjau dulu; kolom kosong tidak menghapus biodata."],
  ["Chat", "Kirim pesan ke pengguna lain. Angka di menu Chat berarti ada pesan belum dibaca. “Online sekarang” menghitung orang lain, Anda tidak ikut dihitung; “Terakhir aktif” adalah waktu terakhir orang itu membuka web."],
  ["Pengaturan", "Atur nama web, pengguna, hak akses site, label chat, dan Cadangan. Hanya untuk yang berhak."],
  ["Semua site", "Bandingkan beberapa site dalam satu tampilan, kalau akunmu memang diberi hak itu."],
] as const;

const ROLES = [
  ["Super admin", "Bisa mengatur semua site dan semua pengguna."],
  ["Admin site", "Bisa mencatat dan mengatur data di site yang diberikan kepadanya."],
  ["Lihat semua site", "Bisa melihat semua site, tetapi tidak bisa mengubah data."],
  ["Lihat saja", "Bisa melihat site yang diberikan, tetapi tidak bisa mengubah data."],
] as const;

const COLUMNS = [
  ["Target umur part (SPO)", "Batas jam pakai part yang ditetapkan di Master", "Contoh batas 1.000 HM berarti part masuk status Ganti part saat umur aktual mencapai 1.000 HM."],
  ["Umur aktual", "HM terakhir unit dikurangi HM saat part dipasang", "Angka utama di kartu. Contoh ganti di HM 6.998 dan HM terakhir 7.504, umur aktualnya 506 HM."],
  ["Estimasi hari ini", "Umur aktual ditambah perkiraan pemakaian sejak HM terakhir dicatat", "Tampil terpisah di bawah angka aktual kalau HM sudah lama tidak diperbarui. Contoh di atas estimasinya bisa 1.286 HM. Ini perkiraan, bukan angka pasti, dan tidak membuat status Ganti part."],
  ["Sisa HM aktual", "Target umur part dikurangi umur aktual", "Masih berapa jam lagi sebelum mencapai target. Contoh sisa 200 HM berarti masih ada 200 jam."],
  ["Lewat target (sisa negatif)", "Umur pakai sudah lebih besar dari target", "Di kartu dibaca “Lewat 200 HM dari target”, bukan sisa −200 HM. Artinya part sudah dipakai 200 jam melewati target. Segera jadwalkan ganti."],
  ["Persen umur part", "Umur dibagi target umur part, lalu dikali 100%", "Persen besar di kanan adalah umur berdasarkan HM terakhir, bukan estimasi hari ini. Persen estimasi tampil di baris estimasi. 50% berarti baru separuh target. Persen status di Hari ini dibagi jumlah part terpasang."],
  ["Umur di atas 100% batas HM", "Part dipakai melewati target", "Contoh umur 2.119 HM dan target 1.000 HM hasilnya 212%. Itu benar, bukan salah hitung. Angkanya ditandai merah."],
  ["Rencana ganti", "Perkiraan tanggal umur part mencapai batas HM", "Dihitung dari sisa HM dan rata-rata pemakaian unit per hari. Makin rutin update HM, makin tepat perkiraannya."],
  ["HM/hari | Acuan", "Rata-rata dari Master Unit atau Kategori", "Dipakai untuk memperkirakan tanggal penggantian dan PS."],
  ["HM/hari | Riwayat", "Selisih HM aktual dibagi selang hari pada riwayat", "Bandingkan dengan acuan. HM/hari yang tidak wajar perlu diperiksa."],
  ["Kotak angka di atas", "Jumlah part menurut statusnya", "Di Daftar dan Hari ini: Pantau HM, Siapkan part, Segera siapkan, Update HM, Ganti part. Data belum lengkap berarti status belum tersedia karena HM ganti, target umur part, atau HM/hari belum diisi. Pilih part untuk melihat alasan. Status berdasarkan HM dan perkiraan, bukan inspeksi AC. Tekan kotak untuk menyaring daftar."],
] as const;

const DO = [
  "Catat Ganti part dan Catat HM hanya lewat menu Catat.",
  "Kalau beberapa part diganti bersamaan, buat satu catatan dan isi beberapa baris part.",
  "Catat HM secara rutin, misalnya tiap minggu atau tiap akhir bulan.",
  "Sebelum Impor Excel, unduh Template Excel dulu dan isi sesuai contoh kolomnya.",
  "Sesudah memilih file Excel, periksa popup Tinjau Impor. Tekan Impor hanya kalau isinya sudah benar.",
  "Koreksi catatan yang salah dari riwayat. Jika terkait PS terverifikasi, gunakan Koreksi PS terakhir terlebih dahulu bila tersedia.",
] as const;

const DONT = [
  "Mengisi part atau jenis pekerjaan pada Catat HM.",
  "Mencatat unit atau part yang belum ada di Master.",
  "Membiarkan catatan yang perlu dicek, angkanya jadi tidak tepat.",
  "Mengimpor file tanpa memeriksa popup Tinjau Impor dulu.",
];

const CHECKS: [string, string][] = [
  ["OK", "Tidak ada masalah yang terdeteksi oleh pemeriksaan otomatis. Bukan jaminan part sehat atau data benar."],
  ["Unit belum ada di Master", "Periksa lagi kode unitnya, atau tambahkan unit di Master."],
  ["Part belum ada di Master", "Pilih part dari daftar, atau tambahkan di Master dan isi target umur part-nya."],
  ["HM saat pasang belum diisi / tanggal salah", "Isi tanggal yang benar dan angka HM-nya."],
  ["Tanggal masih di depan", "Tanggalnya melebihi hari ini. Periksa lagi."],
  ["Angka HM mundur", "HM lebih kecil dari catatan sebelumnya untuk unit yang sama. Cek angka HM atau tanggalnya."],
  ["HM tanggal ini sudah dicatat", "Sudah ada Catat HM untuk unit dan tanggal yang sama. Hapus salah satu."],
  ["HM beda dengan HM ganti part", "Catat HM dan HM ganti part di tanggal yang sama harus sama angkanya."],
  ["Jenis pekerjaan belum dipilih", "Ganti part wajib diisi jenis pekerjaan, misalnya PS atau AC tidak dingin."],
];

const PS_STEPS = [
  ["Isi acuan", "Konfirmasi usulan riwayat PS sekaligus (maks. 50 unit) atau isi acuan manual bila usulan belum tersedia. Pastikan PS benar-benar selesai."],
  ["Atur jadwal", "Target berikutnya otomatis bertambah 250 HM. Tanggal rencana dan mekanik rencana opsional. HM tetap diperbarui lewat Catat HM."],
  ["Catat PS", "Isi tanggal dan HM realisasi. Pilih catatan pendukung, mekanik aktual, dan catatan pekerjaan bila ada; ajukan verifikasi."],
  ["Verifikasi", "Admin memeriksa hasil. Verifikasi selesai memajukan target PS. Kembalikan jika salah; PS belum terverifikasi tetap terbuka."],
] as const;

const PS_CYCLE = [
  ["12.750 HM", "PS 250"], ["13.000 HM", "PS 1000"], ["13.250 HM", "PS 250"],
  ["13.500 HM", "PS 500"], ["13.750 HM", "PS 250"], ["14.000 HM", "PS 2000"],
] as const;

const PS_STATUSES = [
  ["Acuan belum diisi", "Konfirmasi PS terakhir terlebih dahulu."],
  ["Belum jatuh tempo", "HM aktual masih di bawah target."],
  ["Jatuh tempo", "HM aktual sama dengan target."],
  ["Lewat HM", "HM aktual melewati target; jangan lompat PS."],
  ["Cek HM", "HM perlu diperbarui atau diperiksa; estimasi bukan HM aktual."],
  ["Perlu verifikasi", "Realisasi sudah diajukan, belum disahkan."],
] as const;

const KPI_GUIDE = [
  ["PS selesai | Jadwal", "Persentase PS terverifikasi dengan realisasi hingga batas periode, dari jadwal yang jatuh tempo pada periode. Tepat waktu jika realisasi pada/sebelum jadwal; tanpa jadwal tidak masuk rasio."],
  ["PS terverifikasi", "Jumlah PS dengan tanggal aktual dalam periode yang sudah diverifikasi, termasuk tanpa jadwal. Acuan awal tidak dihitung."],
  ["Breakdown unschedule", "Unit unik dengan catatan ganti part karena breakdown tidak terencana. Beberapa part pada unit yang sama tetap satu unit."],
  ["Breakdown berulang", "Unit dengan minimal 2 tanggal breakdown berbeda dalam 30 hari hingga akhir periode."],
  ["Umur part / target", "Rata-rata persentase umur tiap interval penggantian valid terhadap target HM Master saat ini. Bisa lebih dari 100%."],
  ["Mekanik tercatat", "Jumlah orang dengan identitas mekanik terverifikasi pada catatan ganti. Bukan produktivitas per jam."],
  ["Backlog aktif", "Jumlah backlog yang masih terbuka atau dijadwalkan."],
  ["Lewat tenggat", "Backlog aktif dengan target tanggal sebelum hari ini. Tanpa target tidak dihitung terlambat."],
  ["Menunggu part", "Backlog aktif dengan status pengadaan belum tersedia."],
  ["Part tersedia", "Backlog aktif dengan part tersedia; pekerjaan belum tentu selesai."],
] as const;

function GuideRows({ rows }: { rows: readonly (readonly [string, string])[] }) {
  return <dl className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-soft/30 text-xs sm:text-sm">
    {rows.map(([name, text]) => (
      <div key={name} className="grid min-w-0 gap-0.5 px-2.5 py-1.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] sm:gap-3">
        <dt className="min-w-0 break-words font-semibold text-ink">{name}</dt>
        <dd className="min-w-0 break-words text-muted">{text}</dd>
      </div>
    ))}
  </dl>;
}

function Section({ n, title, description, children }: { n: number; title: string; description?: string; children: ReactNode }) {
  return (
    <div id={`panduan-${n}`} className="min-w-0 scroll-mt-16 md:scroll-mt-28 xl:scroll-mt-16">
      <SectionCard description={description} title={
        <span className="flex min-w-0 items-center gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-soft font-mono text-xs text-steel">{n}</span>
          <span className="min-w-0 break-words">{title}</span>
        </span>
      }>
        <div className="min-w-0 max-w-none text-sm leading-relaxed text-ink">{children}</div>
      </SectionCard>
    </div>
  );
}

function Panduan() {
  return (
    <div className="min-w-0 space-y-2">
      <PageHeader icon={PageIcon} title="Panduan penggunaan"
        description="Alur kerja, PS, evaluasi, dan arti indikator."
      />
      <p className="max-w-[72ch] rounded-2xl border border-line bg-card px-3 py-2.5 text-sm leading-relaxed text-ink/80">
        <strong className="text-ink">HM = jam kerja mesin.</strong> CN = kode unit. Contoh: DT001, HM 12.019 jam. Kalau kartu menulis “HM 14 hari lalu — perlu diperbarui”, angka HM unit itu terakhir dicatat 14 hari lalu.
      </p>

      <nav aria-label="Navigasi panduan" className="guide-nav grid min-w-0 md:sticky md:top-[3.75rem] max-w-full auto-rows-fr grid-cols-[repeat(2,minmax(0,1fr))] gap-1.5 rounded-2xl border border-line bg-card p-1.5  sm:grid-cols-[repeat(4,minmax(0,1fr))] xl:grid-cols-[repeat(8,minmax(0,1fr))]">
        {([
          { n: 1, label: "Menu dan alur", icon: Workflow },
          { n: 2, label: "Jenis catatan", icon: ClipboardList },
          { n: 3, label: "Arti angka", icon: Calculator },
          { n: 4, label: "Status dan Daftar", icon: ShieldCheck },
          { n: 5, label: "Halaman lain", icon: ListChecks },
          { n: 6, label: "Pesan cek", icon: AlertTriangle },
          { n: 7, label: "Planning PS", icon: CalendarClock },
          { n: 8, label: "Evaluasi & KPI", icon: BarChart3 },
        ]).map((item) => {
          const Icon = item.icon;
          return (
            <a key={item.n} href={`#panduan-${item.n}`} className="flex h-full min-h-9 min-w-0 items-center gap-[6px] whitespace-normal rounded-lg bg-soft/50 px-2 py-1.5 md:min-h-8 text-left transition-colors hover:bg-soft focus-visible:outline-2 focus-visible:outline-steel">
              <Icon className="h-4 w-4 shrink-0 text-steel" aria-hidden="true" />
              <span className="font-mono text-[11px] text-muted">{item.n}</span>
              <span className="min-w-0 flex-1 break-words text-[13px] font-semibold leading-snug text-ink">{item.label}</span>
            </a>
          );
        })}
      </nav>

      <Section n={1} title="Menu dan alur kerja" description="Menu bawah HP: Hari ini, Catat, Daftar, HM, Lainnya.">
        <ol className="grid grid-cols-[minmax(0,1fr)] items-start gap-2 min-[560px]:grid-cols-[repeat(2,minmax(0,1fr))] lg:grid-cols-[repeat(3,minmax(0,1fr))] xl:grid-cols-[repeat(6,minmax(0,1fr))]">
          {STEPS.map((step, index) => (
            <li key={step.title} className="min-w-0">
              <Link to={step.to} aria-label={`Buka ${step.link}`} title={`Buka ${step.link}`} className="flex h-auto min-w-0 flex-col overflow-hidden rounded-xl bg-soft/50 transition-colors hover:bg-soft">
              <span className="flex items-center gap-2 px-2.5 py-1.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-card font-mono text-xs font-semibold text-steel">{index + 1}</span>
                <span className="min-w-0 break-words text-sm font-semibold leading-snug">{step.title}</span>
              </span>
              <span className="px-2.5 py-2 text-xs leading-relaxed text-pretty text-muted">{step.text}</span>
              <span className="mt-auto flex items-center justify-between gap-2 px-2.5 py-2 text-[13px] font-semibold text-steel">
                <span className="min-w-0 break-words">Buka {step.link}</span>
                <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </span>
              </Link>
            </li>
          ))}
        </ol>
        <dl className="mt-2 grid grid-cols-[repeat(2,minmax(0,1fr))] items-start gap-1.5 sm:gap-2 lg:grid-cols-[repeat(5,minmax(0,1fr))] [&>*:last-child]:col-span-2 lg:[&>*:last-child]:col-span-1">
          {MENUS.map(([name, text]) => (
            <div key={name} className="flex h-auto min-w-0 flex-col rounded-xl border border-line bg-soft/50 px-2.5 py-1.5">
              <dt className="min-w-0 break-words text-sm font-semibold leading-snug">{name}</dt>
              <dd className="mt-1 break-words text-xs leading-relaxed text-muted">{text}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section n={2} title="Dua jenis catatan" description="Satu catatan untuk satu kejadian. Jangan dicampur.">
        <CardGrid gap="gap-2" cols="sm:grid-cols-[repeat(2,minmax(0,1fr))]">
          <div className="h-auto min-w-0 break-words rounded-xl border border-line bg-soft/50 px-2.5 py-1.5">
            <h3 className="text-sm font-semibold">Ganti part</h3>
            <dl className="mt-1.5 grid min-w-0 grid-cols-1 gap-y-0.5 sm:grid-cols-[minmax(7rem,9rem)_minmax(0,1fr)] sm:gap-x-3 sm:gap-y-1.5 text-xs sm:text-sm">
              <dt className="min-w-0 break-words font-medium text-muted">Kode unit (CN)</dt>
              <dd className="min-w-0 break-words">pilih dari daftar (harus ada di Master)</dd>
              <dt className="min-w-0 break-words font-medium text-muted">Tanggal</dt>
              <dd className="min-w-0 break-words">tanggal penggantian</dd>
              <dt className="min-w-0 break-words font-medium text-muted">HM</dt>
              <dd className="min-w-0 break-words">HM unit saat penggantian</dd>
              <dt className="min-w-0 break-words font-medium text-muted">Komponen</dt>
              <dd className="min-w-0 break-words">yang diganti, satu baris per komponen</dd>
              <dt className="min-w-0 break-words font-medium text-muted">Jenis pekerjaan</dt>
              <dd className="min-w-0 break-words">misalnya PS 250 atau AC tidak dingin (wajib)</dd>
            </dl>
            <p className="mt-2 max-w-[72ch] text-xs leading-relaxed text-pretty text-ink/75">
              Contoh: DT030-0250 ganti RECEIVER DRIER dan EXPANSION VALVE tanggal 5 Sep 2026 di HM 12.019: satu catatan, dua baris komponen.
            </p>
          </div>
          <div className="h-auto min-w-0 break-words rounded-xl border border-line bg-soft/50 px-2.5 py-1.5">
            <h3 className="text-sm font-semibold">Catat HM</h3>
            <dl className="mt-1.5 grid min-w-0 grid-cols-[minmax(4.5rem,6rem)_minmax(0,1fr)] gap-x-2 gap-y-1.5 text-xs sm:text-sm">
              <dt className="min-w-0 break-words font-medium text-muted">Kode unit (CN)</dt>
              <dd className="min-w-0 break-words">pilih dari daftar</dd>
              <dt className="min-w-0 break-words font-medium text-muted">Tanggal</dt>
              <dd className="min-w-0 break-words">tanggal pembacaan HM</dd>
              <dt className="min-w-0 break-words font-medium text-muted">HM</dt>
              <dd className="min-w-0 break-words">angka HM meter</dd>
              <dt className="min-w-0 break-words font-medium text-muted">Komponen</dt>
              <dd className="min-w-0 break-words">kosongkan</dd>
            </dl>
            <p className="mt-2 max-w-[72ch] text-xs leading-relaxed text-pretty text-ink/75">
              Contoh: Catat HM semua unit tiap akhir bulan, satu catatan per unit. Makin rutin, HM per hari dan tanggal rencana makin akurat.
            </p>
          </div>
        </CardGrid>
      </Section>

      <Section n={3} title="Arti angka" description="Umur, sisa HM, persen, rencana ganti.">
        <dl className="divide-y divide-line overflow-hidden rounded-xl bg-soft/50 md:hidden">
          {COLUMNS.map(([name, how, read]) => (
            <div key={name} className="grid grid-cols-1 gap-y-0.5 px-2.5 py-2 even:bg-soft/50">
              <dt className="min-w-0 break-words text-[13px] font-semibold text-steel">{name}</dt>
              <dd className="min-w-0">
                <span className="block break-words text-[13px] font-medium">{how}</span>
                <span className="mt-0.5 block break-words text-xs leading-relaxed text-muted">{read}</span>
              </dd>
            </div>
          ))}
        </dl>
        <div className="hidden min-w-0 overflow-hidden rounded-2xl border border-line bg-card md:block"><div className="min-w-0 overflow-x-auto" role="region" aria-label="Tabel arti angka" tabIndex={0}>
          <Table className="w-full min-w-[34rem] table-fixed text-left lg:min-w-[46rem] xl:min-w-[54rem]">
            <TableHeader>
              <TableRow>
                <TableHead scope="col" className="whitespace-nowrap">Nama</TableHead>
                <TableHead scope="col" className="whitespace-nowrap">Cara hitung</TableHead>
                <TableHead scope="col" className="whitespace-nowrap">Cara membaca</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {COLUMNS.map(([name, how, read]) => (
                <TableRow key={name}>
                  <TableHead scope="row" className="w-[18%] min-w-0 break-words text-left align-top text-[13px] font-semibold text-ink" title={name}>{name}</TableHead>
                  <TableCell className="w-[41%] min-w-0 break-words align-top">{how}</TableCell>
                  <TableCell className="w-[41%] min-w-0 break-words align-top text-muted">{read}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div></div>
        <p className="mt-2 max-w-[72ch] text-xs leading-relaxed text-pretty text-ink/75">
          Target 1.000 HM · terpakai 1.200 HM · lewat 200 HM = 120%.
        </p>
      </Section>

      <Section n={4} title="Status dan cara memakai Daftar" description="Warna status = tindakan.">
        <ul className="grid grid-cols-[repeat(2,minmax(0,1fr))] items-start gap-2 text-xs sm:grid-cols-6 sm:text-sm xl:grid-cols-[repeat(5,minmax(0,1fr))] max-sm:[&>*:last-child]:col-span-2 sm:[&>*]:col-span-2 sm:[&>*:nth-child(n+4)]:col-span-3 xl:[&>*]:col-span-1">
          <li className="flex h-auto min-w-0 flex-col items-start gap-1 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5">
            <StatusBadge status="AMAN" />
            <span className="min-w-0 break-words leading-relaxed">Perkiraan ganti belum masuk batas persiapan site, misalnya lebih dari 2 bulan jika batasnya 2 bulan. Tetap pantau HM.</span>
          </li>
          <li className="flex h-auto min-w-0 flex-col items-start gap-1 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5">
            <StatusBadge status="PREPARE PART" />
            <span className="min-w-0 break-words leading-relaxed">Jadwal ganti masuk batas persiapan site. Mulai siapkan part.</span>
          </li>
          <li className="flex h-auto min-w-0 flex-col items-start gap-1 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5">
            <StatusBadge status="URGENT PREPARE" />
            <span className="min-w-0 break-words leading-relaxed">Perkiraan jadwal masuk batas segera atau sudah lewat. Siapkan part dan jadwal ganti.</span>
          </li>
          <li className="flex h-auto min-w-0 flex-col items-start gap-1 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5">
            <StatusBadge status="CEK HM" />
            <span className="min-w-0 break-words leading-relaxed">Perkiraan jadwal sudah lewat, tetapi HM unit lama belum diperbarui. Update HM dulu.</span>
          </li>
          <li className="flex h-auto min-w-0 flex-col items-start gap-1 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5">
            <StatusBadge status="OVERDUE" />
            <span className="min-w-0 break-words leading-relaxed">Umur pakai aktual sudah mencapai atau melewati batas HM penggantian (SPO). Contoh: batas 1.000 HM, umur aktual 1.000 HM atau lebih. Prioritaskan penggantian.</span>
          </li>
        </ul>
        <p className="mt-1 text-xs text-muted"><strong>Data belum lengkap:</strong> isi HM saat ganti di Catat, target umur di Master Part, atau HM/hari di Master Unit/Kategori sesuai alasan pada detail part.</p>
        <div className="mt-2 grid grid-cols-[repeat(2,minmax(0,1fr))] items-start gap-2 text-xs leading-relaxed sm:text-sm lg:grid-cols-[repeat(4,minmax(0,1fr))]">
          <p className="h-auto min-w-0 break-words rounded-xl border border-line bg-soft/50 px-2.5 py-1.5"><strong>Kartu</strong> enak dibaca di HP. Satu kartu untuk satu part, sisa HM terlihat besar.</p>
          <p className="h-auto min-w-0 break-words rounded-xl border border-line bg-soft/50 px-2.5 py-1.5"><strong>Tabel</strong> enak untuk melihat banyak part sekaligus, terutama di layar lebar.</p>
          <p className="h-auto min-w-0 break-words rounded-xl border border-line bg-soft/50 px-2.5 py-1.5"><strong>Status part</strong> dan <strong>Filter lainnya</strong> untuk menyaring, misalnya hanya status Ganti part atau hanya part tertentu. Tekan Atur ulang untuk kembali seperti semula.</p>
          <p className="h-auto min-w-0 break-words rounded-xl border border-line bg-soft/50 px-2.5 py-1.5"><strong>Atur batas status</strong> untuk mengatur batas Siapkan part dan Segera siapkan sesuai batas bulan site, dalam hitungan bulan sebelum rencana ganti.</p>
        </div>
        <p className="mt-2 max-w-[72ch] text-xs leading-relaxed text-pretty text-ink/75">
          Status menunjukkan langkah berikutnya, bukan penilaian kondisi fisik AC. Lihat batas masing-masing site. Batasnya diatur lewat tombol Atur batas status di Daftar.
        </p>
      </Section>

      <Section n={5} title="Halaman lain, Excel, dan hak akses" description="Menu Lainnya, Excel, peran.">
        <dl className="mb-2 grid grid-cols-[repeat(2,minmax(0,1fr))] items-start gap-1.5 sm:gap-2 lg:grid-cols-[repeat(4,minmax(0,1fr))]">
          {PAGES.map(([name, text]) => (
            <div key={name} className="flex h-auto min-w-0 flex-col rounded-xl border border-line bg-soft/50 px-2.5 py-1.5">
              <dt className="min-w-0 break-words text-sm font-semibold leading-snug">{name}</dt>
              <dd className="mt-1 break-words text-xs leading-relaxed text-muted">{text}</dd>
            </div>
          ))}
        </dl>
        <p className="mb-2 max-w-[72ch] text-xs leading-relaxed text-ink/80 sm:text-sm">
          <strong className="text-ink">Excel:</strong> Unduh Excel artinya mengambil file dari web. Impor Excel artinya memasukkan file ke web. Template Excel adalah contoh file kosong yang kolomnya sudah benar. Ekspor Master mengikuti filter atau semua data. Impor Master mencocokkan CN unit/nama; tinjau perubahan lama → baru sebelum menyimpan. Kolom kosong tidak menghapus data lama. Impor ulang tidak menggandakan data yang sama.
        </p>
        <dl className="mb-2 grid grid-cols-[repeat(2,minmax(0,1fr))] items-start gap-1.5 sm:gap-2 lg:grid-cols-[repeat(4,minmax(0,1fr))]">
          {ROLES.map(([name, text]) => (
            <div key={name} className="flex h-auto min-w-0 flex-col rounded-xl border border-line bg-soft/50 px-2.5 py-1.5">
              <dt className="min-w-0 break-words text-sm font-semibold leading-snug">{name}</dt>
              <dd className="mt-1 break-words text-xs leading-relaxed text-muted">{text}</dd>
            </div>
          ))}
        </dl>
        <CardGrid gap="gap-2" cols="sm:grid-cols-[repeat(2,minmax(0,1fr))]">
          <ul className="flex h-auto min-w-0 flex-col gap-1 rounded-xl bg-ok-bg/60 p-2.5 text-[13px] leading-relaxed sm:text-sm">
            {DO.map((item) => (
              <li key={item} className="flex gap-2">
                <span className="font-semibold text-ok" aria-hidden="true">✓</span>
                <span className="min-w-0 break-words">{item}</span>
              </li>
            ))}
          </ul>
          <ul className="flex h-auto min-w-0 flex-col gap-1 rounded-xl bg-danger-bg/60 p-2.5 text-[13px] leading-relaxed sm:text-sm">
            {DONT.map((item) => (
              <li key={item} className="flex gap-2">
                <span className="font-semibold text-danger" aria-hidden="true">✕</span>
                <span className="min-w-0 break-words">{item}</span>
              </li>
            ))}
            <li className="mt-auto border-t border-line pt-2 text-xs text-muted">Ragu sebelum menyimpan? Periksa lagi unit, part, tanggal, dan HM-nya, atau tanya admin site.</li>
          </ul>
        </CardGrid>
      </Section>

      <Section n={6} title="Pesan cek" description="Perbaiki sesuai petunjuk di sampingnya.">
        <dl className="divide-y divide-line overflow-hidden rounded-xl bg-soft/50 text-[13px] sm:text-sm">
          {CHECKS.map(([message, fix]) => (
            <div key={message} className="grid gap-0.5 px-2.5 py-1.5 even:bg-soft/50 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-4">
              <dt className={`min-w-0 break-words ${message === "OK" ? "font-medium text-ok" : "font-medium"}`}>{message}</dt>
              <dd className="min-w-0 break-words text-muted">{fix}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section n={7} title="Planning Service PS" description="Dari acuan terakhir sampai realisasi terverifikasi.">
        <div className="space-y-2">
          <Link to="/planning-service" search={{ unit: undefined, catat: undefined }} className="inline-flex items-center gap-1.5 text-xs font-semibold text-steel hover:underline">Buka Planning Service <ArrowUpRight className="size-3.5" aria-hidden="true" /></Link>
          <ol className="grid min-w-0 gap-1.5 sm:grid-cols-2 xl:grid-cols-4">
            {PS_STEPS.map(([name, text], index) => (
              <li key={name} className="flex min-w-0 items-start gap-2 rounded-xl border border-line bg-soft/30 p-2">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-lg bg-card font-mono text-xs font-semibold text-steel">{index + 1}</span>
                <div className="min-w-0"><h3 className="break-words text-sm font-semibold">{name}</h3><p className="mt-0.5 break-words text-xs text-muted">{text}</p></div>
              </li>
            ))}
          </ol>
          <div className="grid min-w-0 items-start gap-2 xl:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <h3 className="text-sm font-semibold">Siklus PS (contoh target nominal)</h3>
              <p className="text-xs text-muted">Kelipatan 2.000 → PS 2000; 1.000 → PS 1000; 500 → PS 500; lainnya → PS 250. Pilih kelipatan terbesar yang sesuai.</p>
              <dl className="grid min-w-0 grid-cols-2 gap-1.5 sm:grid-cols-3">
                {PS_CYCLE.map(([target, kind]) => (
                  <div key={target} className="min-w-0 rounded-lg border border-line bg-soft/30 px-2 py-1.5">
                    <dt className="break-words text-xs tabular-nums text-muted">{target}</dt><dd className="break-words text-sm font-semibold">{kind}</dd>
                  </div>
                ))}
              </dl>
              <p className="rounded-lg border border-line bg-card px-2.5 py-1.5 text-xs"><strong>Contoh:</strong> Target PS 500 di 12.500 HM, dilakukan pada 12.750 HM. Tetap PS 500 (lewat 250 HM), bukan PS 250. Setelah diverifikasi, target berikutnya 12.750 HM.</p>
              <p className="text-xs text-muted">Sisa HM = target − HM aktual terakhir. Estimasi tanggal berasal dari HM/hari acuan; jadwal adalah tanggal rencana yang dipilih admin. Verifikasi memakai catatan HM yang cocok atau membuat Catat HM, bukan menggandakan ganti part. Riwayat menyimpan realisasi dan hasil verifikasi.</p>
            </div>
            <div className="min-w-0 space-y-1.5">
              <h3 className="text-sm font-semibold">Arti status PS</h3>
              <GuideRows rows={PS_STATUSES} />
              <p className="text-xs text-muted">Klik Riwayat untuk melihat PS sebelumnya. Koreksi PS terakhir bila tersedia; catatan HM dan part asli tetap tersimpan.</p>
            </div>
          </div>
        </div>
      </Section>

      <Section n={8} title="Evaluasi dan KPI operasional" description="Hari ini dan Detail Unit; sumbernya dari catatan yang sudah ada.">
        <div className="space-y-2">
          <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-steel hover:underline">Buka Hari ini <ArrowUpRight className="size-3.5" aria-hidden="true" /></Link>
          <div className="grid min-w-0 items-start gap-2 lg:grid-cols-3">
            <article className="min-w-0 space-y-1.5 rounded-xl border border-line bg-soft/30 p-2.5">
              <h3 className="text-sm font-semibold">Repeat Breakdown &amp; PICA</h3>
              <p className="text-xs text-muted">Minimal 2 tanggal ganti part karena breakdown dalam 30 hari. Hanya kategori dengan aturan Breakdown Unschedule yang dihitung. 3 part diganti pada hari sama dihitung 1 hari breakdown.</p>
              <ol className="list-decimal space-y-1 pl-4 text-xs leading-relaxed">
                <li>Pilih unit pada Repeat Breakdown, lalu periksa bukti tanggal, HM, jenis pekerjaan, dan part. Pekerjaan belum berkategori diatur lewat Master Data.</li>
                <li>Buat PICA, isi akar masalah, tindakan perbaikan; PIC dan target selesai opsional.</li>
                <li>Isi hasil verifikasi, lalu Tandai selesai. Jika bukti berubah, perbarui bukti sebelum menutup.</li>
              </ol>
              <p className="text-xs text-muted"><strong>Hasil:</strong> riwayat investigasi dan tindak lanjut. Breakdown tanpa catatan ganti part tidak terhitung.</p>
            </article>
            <article className="min-w-0 space-y-1.5 rounded-xl border border-line bg-soft/30 p-2.5">
              <h3 className="text-sm font-semibold">Kontrol Pasca-Service</h3>
              <p className="text-xs text-muted">Memisahkan ganti part terjadwal sebelum target dari part yang perlu evaluasi. 100% adalah target lifetime, bukan syarat kelulusan service.</p>
              <ol className="list-decimal space-y-1 pl-4 text-xs leading-relaxed">
                <li>Pilih Perlu evaluasi untuk breakdown atau jenis yang belum pasti. Ganti terjadwal dapat dilihat melalui filter Terjadwal &lt; target.</li>
                <li>Periksa kedua catatan ganti part, lalu pilih hasil evaluasi berdasarkan pemeriksaan.</li>
                <li>Isi penyebab, tindakan, hasil verifikasi, lalu Tandai selesai.</li>
              </ol>
              <p className="text-xs text-muted"><strong>Hasil:</strong> umur aktual = HM penggantian berikutnya − HM pemasangan. Target mengikuti Master saat ini; interval tidak valid perlu dicek.</p>
            </article>
            <article className="min-w-0 space-y-1.5 rounded-xl border border-line bg-soft/30 p-2.5">
              <h3 className="text-sm font-semibold">Validasi data</h3>
              <p className="text-xs text-muted">Menandai HM tidak wajar, duplikasi, tanggal salah, dan Master belum lengkap. Contoh: 600 HM dalam 10 hari = 60 HM/hari, perlu dicek.</p>
              <ol className="list-decimal space-y-1 pl-4 text-xs leading-relaxed">
                <li>Filter Section atau jenis temuan, lalu pilih catatan/unit.</li>
                <li>Periksa bukti dan koreksi sumber melalui Catat atau Master jika memang salah.</li>
                <li>Setelah data diperbarui, temuan yang sudah teratasi hilang.</li>
              </ol>
              <p className="text-xs text-muted"><strong>Hasil:</strong> jumlah catatan dan unit Master yang perlu dicek, bukan jumlah seluruh kesalahan. Tidak menghapus atau mengubah data otomatis.</p>
            </article>
          </div>
          <h3 className="text-sm font-semibold">KPI Operasional</h3>
          <p className="text-xs text-muted">Pilih bulan dan Section, lalu klik indikator untuk rincian. Enam indikator mengikuti periode; empat indikator Backlog mengikuti kondisi saat ini.</p>
          <div className="grid min-w-0 items-start gap-2 lg:grid-cols-2">
            <div className="min-w-0 space-y-1"><h4 className="text-xs font-semibold text-steel">KPI | Periode</h4><GuideRows rows={KPI_GUIDE.slice(0, 6)} /></div>
            <div className="min-w-0 space-y-1">
              <h4 className="text-xs font-semibold text-steel">Backlog | Saat ini</h4><GuideRows rows={KPI_GUIDE.slice(6)} />
              <h4 className="pt-1 text-xs font-semibold text-steel">Cara membaca KPI</h4>
              <GuideRows rows={[
                ["Contoh pencapaian PS", "8 dari 10 PS jatuh tempo terverifikasi = 80%."],
                ["Angka —", "Tidak ada dasar hitung atau data belum tersedia, bukan 0."],
                ["Periode lama", "Dihitung dari data tersimpan saat ini, bukan snapshot bulan lama."],
              ]} />
            </div>
          </div>
          <p className="text-xs text-muted">Admin yang berwenang mengisi PS, PICA, evaluasi, dan koreksi; akun lihat saja membaca hasil.</p>
        </div>
      </Section>
    </div>
  );
}
