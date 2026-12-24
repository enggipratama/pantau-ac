import { useState } from "react";
import { useMediaQuery } from "@/lib/use-media";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { PageHeader } from "@/components/page-header";
import { BookOpenText as PageIcon, ArrowUpRight, ClipboardList, Calculator, ShieldCheck, ListChecks, AlertTriangle, Workflow } from "lucide-react";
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
  { title: "Cek data dasar", text: "Unit, part, jenis pekerjaan / kerusakan, dan kategori harus sudah ada di Master (Data Master). Kalau belum ada, tambahkan dulu di sana.", to: "/master", link: "Master" },
  { title: "Catat kejadian", text: "Di menu Catat, pilih Ganti part kalau part diganti. Pilih Catat HM kalau hanya mencatat angka HM terbaru.", to: "/input", link: "Catat" },
  { title: "Lihat yang penting", text: "Buka Hari ini. Di sana terlihat part yang harus disiapkan, yang sudah lewat, dan data yang perlu dicek.", to: "/", link: "Hari ini" },
  { title: "Cari part", text: "Buka Daftar untuk melihat semua part. Pakai kotak cari, Status part, atau Filter lainnya supaya tidak perlu menggulir jauh.", to: "/monitoring", link: "Daftar" },
  { title: "Siapkan kebutuhan", text: "Buka Kebutuhan Part untuk melihat perkiraan part yang akan diganti pada bulan yang dipilih.", to: "/kebutuhan-part", link: "Kebutuhan Part" },
] as const;

const MENUS = [
  ["Hari ini", "Ringkasan hari ini. Lihat dulu yang lewat dan yang harus segera disiapkan."],
  ["Catat", "Tempat mengisi Ganti part dan Catat HM. Menu ini hanya untuk admin."],
  ["Daftar", "Daftar Part terpasang dan riwayatnya. Semua part yang terpasang ada di sini."],
  ["HM", "Angka HM terakhir tiap unit dan rata-rata pemakaian HM per hari."],
  ["Lainnya", "Menu lain di HP: Backlog, Kebutuhan Part, Tren, Master, Karyawan, Chat, dan Panduan."],
] as const;

const PAGES = [
  ["Kebutuhan Part", "Perkiraan part yang perlu disiapkan per bulan. Pilih periode dan bulan, lalu tekan Unduh Excel kalau perlu file Excel."],
  ["Backlog", "Catatan pekerjaan yang belum selesai, dari part diminta sampai pekerjaan selesai. PIC artinya penanggung jawab."],
  ["Analisis", "Jumlah ganti part per bulan dan aktivitas mekanik. Berguna untuk melihat bulan paling sibuk."],
  ["Master", "Data Master: unit, part beserta target umur part (HM), jenis pekerjaan / kerusakan (di banyak site isinya PS, servis berkala), dan kategori. Ubah di sini kalau ada unit atau part baru."],
  ["Karyawan", "Daftar karyawan dan mekanik. Kolom Part diganti dan Unit ditangani menunjukkan pekerjaan tiap mekanik. Data bisa diimpor dari Excel, lalu diperiksa dulu sebelum disimpan."],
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
  ["Target umur part (SPO)", "Batas jam pakai part yang ditetapkan di Master", "Contoh target 1.000 HM artinya part sebaiknya diganti sebelum dipakai 1.000 jam."],
  ["Umur aktual", "HM terakhir unit dikurangi HM saat part dipasang", "Angka utama di kartu. Contoh ganti di HM 6.998 dan HM terakhir 7.504, umur aktualnya 506 HM."],
  ["Estimasi hari ini", "Umur aktual ditambah perkiraan pemakaian sejak HM terakhir dicatat", "Tampil terpisah di bawah angka aktual kalau HM sudah lama tidak diperbarui. Contoh di atas estimasinya bisa 1.286 HM. Ini perkiraan, bukan angka pasti, dan tidak membuat status Lewat target HM."],
  ["Sisa HM aktual", "Target umur part dikurangi umur aktual", "Masih berapa jam lagi sebelum mencapai target. Contoh sisa 200 HM berarti masih ada 200 jam."],
  ["Lewat target (sisa negatif)", "Umur pakai sudah lebih besar dari target", "Di kartu dibaca “Lewat 200 HM dari target”, bukan sisa −200 HM. Artinya part sudah dipakai 200 jam melewati target. Segera jadwalkan ganti."],
  ["Persen umur part", "Umur dibagi target umur part, lalu dikali 100%", "Persen besar di kanan adalah aktual. Persen estimasi tampil di baris estimasi. 50% berarti baru separuh target. Persen status di Hari ini dibagi jumlah part terpasang."],
  ["Persen di atas 100%", "Part dipakai melewati target", "Contoh umur 2.119 HM dan target 1.000 HM hasilnya 212%. Itu benar, bukan salah hitung. Angkanya ditandai merah."],
  ["Rencana ganti", "Perkiraan tanggal part mencapai target", "Dihitung dari sisa HM dan rata-rata pemakaian unit per hari. Makin rutin update HM, makin tepat perkiraannya."],
  ["HM per hari", "Rata-rata unit dipakai berapa HM dalam sehari", "Kalau muncul tanda perlu dicek, rata-rata ini mungkin sudah tidak sesuai pemakaian sekarang."],
  ["Kotak angka di atas", "Jumlah part menurut statusnya", "Di menu Part: Semua part terpasang, Aman, Perlu disiapkan (Siapkan part · 1–2 bulan + Segera siapkan · ≤1 bulan), Lewat target HM. Di Hari ini dan Semua site, Perbarui HM tampil terpisah supaya jumlah status sama dengan part terpasang. Tekan kotaknya untuk menyaring daftar."],
] as const;

const DO = [
  "Gunakan Catat untuk penggantian part. HM juga bisa diisi dari Hari ini dan HM.",
  "Kalau beberapa part diganti bersamaan, buat satu catatan dan isi beberapa baris part.",
  "Catat HM secara rutin, misalnya tiap minggu atau tiap akhir bulan.",
  "Sebelum Impor Excel, unduh Template Excel dulu dan isi sesuai contoh kolomnya.",
  "Sesudah memilih file Excel, periksa popup Tinjau Impor. Tekan Impor hanya kalau isinya sudah benar.",
  "Kalau catatan salah, ubah atau hapus dari riwayat unit supaya jadwal ikut benar.",
] as const;

const DONT = [
  "Mengisi part atau jenis pekerjaan / kerusakan pada Catat HM.",
  "Mencatat unit atau part yang belum ada di Master.",
  "Membiarkan catatan yang perlu dicek, angkanya jadi tidak tepat.",
  "Mengimpor file tanpa memeriksa popup Tinjau Impor dulu.",
];

const CHECKS: [string, string][] = [
  ["Baik", "Data lengkap dan tidak ada yang janggal."],
  ["Unit belum ada di Master", "Periksa lagi kode unitnya, atau tambahkan unit di Master."],
  ["Part belum ada di Master", "Pilih part dari daftar, atau tambahkan di Master dan isi target umur part-nya."],
  ["HM saat pasang belum diisi / tanggal salah", "Isi tanggal yang benar dan angka HM-nya."],
  ["Tanggal masih di depan", "Tanggalnya melebihi hari ini. Periksa lagi."],
  ["HM lebih kecil dari sebelumnya", "HM lebih kecil dari catatan sebelumnya untuk unit yang sama. Cek angka HM atau tanggalnya."],
  ["HM tanggal ini sudah dicatat", "Sudah ada Catat HM untuk unit dan tanggal yang sama. Hapus salah satu."],
  ["HM beda dengan HM ganti part", "Catat HM dan HM ganti part di tanggal yang sama harus sama angkanya."],
  ["Jenis pekerjaan / kerusakan belum dipilih", "Ganti part wajib diisi jenis pekerjaan atau alasan gantinya, misalnya PS atau AC tidak dingin."],
];

function Section({ n, title, description, children }: { n: number; title: string; description?: string; children: ReactNode }) {
  const compact = useMediaQuery("(max-width: 767.98px)");
  if (compact) return (
    <details id={`panduan-${n}`} className="rounded-2xl border border-line bg-card px-3">
      <summary className="cursor-pointer py-4 text-sm font-semibold text-steel">{n}. {title}</summary>
      {description && <p className="mb-2 text-xs text-muted">{description}</p>}
      <div className="pb-3 text-sm leading-relaxed text-ink">{children}</div>
    </details>
  );
  return (
    <div id={`panduan-${n}`} className="h-full min-w-0 scroll-mt-[16.5rem] sm:scroll-mt-[13.5rem] md:scroll-mt-32 lg:scroll-mt-[7.5rem]">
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
  const [search,find]=useState("");
  const help=["Offline · Buka HM lalu Form offline saat masih terhubung. Tunggu status Siap offline. Unduh daftar, lalu tempel ke site yang sesuai saat online.",...COLUMNS.map(row=>row.join(" · ")),...CHECKS.map(row=>row.join(" · ")),...PAGES.map(row=>row.join(" · ")),...ROLES.map(row=>row.join(" · ")),...DO,...DONT.map(s=>"Hindari "+s.toLowerCase()),...STEPS.map(row=>row.text),"HM massal · Buka HM, pilih Tempel dari Excel. Salin CN dan HM tanpa judul. Periksa data sebelum menyimpan.","Prioritas kerja · Pilih part di Hari ini untuk melihat HM terakhir, estimasi, dan jadwal ganti. Pilih Statistik untuk ringkasan site.","Tekan Ctrl + K untuk mencari unit, part, atau mekanik."];
  const matches=help.filter(line=>line.toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <div className="min-w-0 space-y-2">
      <PageHeader icon={PageIcon} title="Panduan penggunaan"
        description="Menu · catat · arti angka."
      />
      <input className="work-search" type="search" aria-label="Cari panduan" placeholder="Cari bantuan, misalnya HM atau Excel" value={search} onChange={e=>find(e.target.value)}/>
      {search.trim()&&<section className="work-block work-card"><h2>{matches.length} hasil</h2>{matches.map((entry,i)=><p key={i} className="py-2">{entry}</p>)}</section>}
      <p className="max-w-[72ch] rounded-2xl border border-line bg-card px-3 py-2.5 text-sm leading-relaxed text-ink/80">
        <strong className="text-ink">HM (hour meter) = jam kerja mesin.</strong> CN = nomor unit. Contoh: CN DT001, HM 12.019 berarti mesin unit itu sudah bekerja 12.019 jam. Kalau kartu menulis “HM 14 hari lalu — perlu diperbarui”, angka HM unit itu terakhir dicatat 14 hari lalu.
      </p>

      <nav aria-label="Navigasi panduan" className="max-md:hidden sticky top-[6.75rem] z-30 grid min-w-0 max-w-full auto-rows-fr grid-cols-[repeat(2,minmax(0,1fr))] gap-1.5 rounded-2xl border border-line bg-card p-1.5 shadow-[0_8px_16px_-12px_rgb(0_0_0/0.35)] sm:grid-cols-[repeat(3,minmax(0,1fr))] md:top-[3.75rem] lg:grid-cols-[repeat(6,minmax(0,1fr))]">
        {([
          { n: 1, label: "Menu dan alur", icon: Workflow },
          { n: 2, label: "Jenis catatan", icon: ClipboardList },
          { n: 3, label: "Arti angka", icon: Calculator },
          { n: 4, label: "Status dan Daftar", icon: ShieldCheck },
          { n: 5, label: "Halaman lain", icon: ListChecks },
          { n: 6, label: "Pesan cek", icon: AlertTriangle },
        ]).map((item) => {
          const Icon = item.icon;
          return (
            <a key={item.n} href={`#panduan-${item.n}`} className="flex h-full min-h-[44px] min-w-0 items-center gap-[6px] whitespace-normal rounded-lg bg-soft/50 px-[10px] py-[8px] text-left transition-colors hover:bg-soft focus-visible:outline-2 focus-visible:outline-steel">
              <Icon className="h-4 w-4 shrink-0 text-steel" aria-hidden="true" />
              <span className="font-mono text-[11px] text-muted">{item.n}</span>
              <span className="min-w-0 flex-1 break-words text-[13px] font-semibold leading-snug text-ink">{item.label}</span>
            </a>
          );
        })}
      </nav>

      <Section n={1} title="Menu dan alur kerja" description="Menu bawah HP: Hari ini, Part, Catat, HM, Lainnya (admin).">
        <ol className="grid grid-cols-[minmax(0,1fr)] items-stretch gap-2 min-[560px]:grid-cols-[repeat(2,minmax(0,1fr))] lg:grid-cols-[repeat(3,minmax(0,1fr))] xl:grid-cols-[repeat(5,minmax(0,1fr))]">
          {STEPS.map((step, index) => (
            <li key={step.title} className={`min-w-0 ${index === STEPS.length - 1 ? "min-[560px]:col-span-2 lg:col-span-1" : ""}`}>
              <Link to={step.to} aria-label={`Buka ${step.link}`} title={`Buka ${step.link}`} className="flex h-full min-w-0 flex-col overflow-hidden rounded-xl bg-soft/50 transition-colors hover:bg-soft">
              <span className="flex items-center gap-2 px-2.5 py-1.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-card font-mono text-xs font-semibold text-steel">{index + 1}</span>
                <span className="min-w-0 break-words text-sm font-semibold leading-snug">{step.title}</span>
              </span>
              <span className="flex-1 px-2.5 py-2 text-xs leading-relaxed text-pretty text-muted">{step.text}</span>
              <span className="mt-auto flex items-center justify-between gap-2 px-2.5 py-2 text-[13px] font-semibold text-steel">
                <span className="min-w-0 break-words">Buka {step.link}</span>
                <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </span>
              </Link>
            </li>
          ))}
        </ol>
        <dl className="mt-2 grid grid-cols-[repeat(2,minmax(0,1fr))] items-stretch gap-1.5 sm:gap-2 lg:grid-cols-[repeat(5,minmax(0,1fr))] [&>*:last-child]:col-span-2 lg:[&>*:last-child]:col-span-1">
          {MENUS.map(([name, text]) => (
            <div key={name} className="flex h-full min-w-0 flex-col rounded-xl border border-line bg-soft/50 px-2.5 py-1.5">
              <dt className="min-w-0 break-words text-sm font-semibold leading-snug">{name}</dt>
              <dd className="mt-1 break-words text-xs leading-relaxed text-muted">{text}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section n={2} title="Dua jenis catatan" description="Satu catatan untuk satu kejadian. Jangan dicampur.">
        <CardGrid gap="gap-2" cols="sm:grid-cols-[repeat(2,minmax(0,1fr))]">
          <div className="h-full min-w-0 break-words rounded-xl border border-line bg-soft/50 px-2.5 py-1.5">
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
              <dt className="min-w-0 break-words font-medium text-muted">Jenis pekerjaan / kerusakan</dt>
              <dd className="min-w-0 break-words">misalnya PS (servis berkala) atau alasan ganti (wajib)</dd>
            </dl>
            <p className="mt-2 max-w-[72ch] text-xs leading-relaxed text-pretty text-ink/75">
              Contoh: DT030-0250 ganti RECEIVER DRIER dan EXPANTION VALVE tanggal 5 Sep 2026 di HM 12.019: satu catatan, dua baris komponen.
            </p>
          </div>
          <div className="h-full min-w-0 break-words rounded-xl border border-line bg-soft/50 px-2.5 py-1.5">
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
          Target 1.000 · terpakai 1.200 · lewat 200 HM = 120%.
        </p>
      </Section>

      <Section n={4} title="Status dan cara memakai Daftar" description="Warna status = tindakan.">
        <ul className="grid grid-cols-[repeat(2,minmax(0,1fr))] items-stretch gap-2 text-xs sm:grid-cols-6 sm:text-sm xl:grid-cols-[repeat(5,minmax(0,1fr))] max-sm:[&>*:last-child]:col-span-2 sm:[&>*]:col-span-2 sm:[&>*:nth-child(n+4)]:col-span-3 xl:[&>*]:col-span-1">
          <li className="flex h-full min-w-0 flex-col items-start gap-1 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5">
            <StatusBadge status="AMAN" />
            <span className="min-w-0 break-words leading-relaxed">Masih lama sampai waktunya ganti. Belum perlu disiapkan.</span>
          </li>
          <li className="flex h-full min-w-0 flex-col items-start gap-1 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5">
            <StatusBadge status="PREPARE PART" />
            <span className="min-w-0 break-words leading-relaxed">Jadwal ganti ≤2 bulan lagi. Mulai siapkan atau pesan part-nya.</span>
          </li>
          <li className="flex h-full min-w-0 flex-col items-start gap-1 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5">
            <StatusBadge status="URGENT PREPARE" />
            <span className="min-w-0 break-words leading-relaxed">Jadwal ganti ≤1 bulan lagi. Part harus sudah siap dan jadwal ganti dibuat.</span>
          </li>
          <li className="flex h-full min-w-0 flex-col items-start gap-1 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5">
            <StatusBadge status="CEK HM" />
            <span className="min-w-0 break-words leading-relaxed">Perkiraan jadwal sudah lewat, tetapi HM unit lama belum diperbarui. Perbarui HM dulu.</span>
          </li>
          <li className="flex h-full min-w-0 flex-col items-start gap-1 rounded-xl border border-line bg-soft/50 px-2.5 py-1.5">
            <StatusBadge status="OVERDUE" />
            <span className="min-w-0 break-words leading-relaxed">Umur pakai sudah mencapai target HM. Segera ganti.</span>
          </li>
        </ul>
        <div className="mt-2 grid grid-cols-[repeat(2,minmax(0,1fr))] items-stretch gap-2 text-xs leading-relaxed sm:text-sm lg:grid-cols-[repeat(4,minmax(0,1fr))]">
          <p className="h-full min-w-0 break-words rounded-xl border border-line bg-soft/50 px-2.5 py-1.5"><strong>Kartu</strong> enak dibaca di HP. Satu kartu untuk satu part, sisa HM terlihat besar.</p>
          <p className="h-full min-w-0 break-words rounded-xl border border-line bg-soft/50 px-2.5 py-1.5"><strong>Tabel</strong> enak untuk melihat banyak part sekaligus, terutama di layar lebar.</p>
          <p className="h-full min-w-0 break-words rounded-xl border border-line bg-soft/50 px-2.5 py-1.5"><strong>Status part</strong> dan <strong>Filter lainnya</strong> untuk menyaring, misalnya hanya status Lewat target HM atau hanya part tertentu. Tekan Atur ulang untuk kembali seperti semula.</p>
          <p className="h-full min-w-0 break-words rounded-xl border border-line bg-soft/50 px-2.5 py-1.5"><strong>Atur jadwal ganti</strong> untuk mengatur batas Siapkan part · 1–2 bulan dan Segera siapkan · ≤1 bulan, dalam hitungan bulan sebelum rencana ganti.</p>
        </div>
        <p className="mt-2 max-w-[72ch] text-xs leading-relaxed text-pretty text-ink/75">
          Label status sama di semua halaman: Siapkan part · 1–2 bulan, Segera siapkan · ≤1 bulan. Batasnya diatur lewat tombol Atur jadwal ganti di Daftar.
        </p>
      </Section>

      <Section n={5} title="Halaman lain, Excel, dan hak akses" description="Menu Lainnya, Excel, peran.">
        <dl className="mb-2 grid grid-cols-[repeat(2,minmax(0,1fr))] items-stretch gap-1.5 sm:gap-2 lg:grid-cols-[repeat(4,minmax(0,1fr))]">
          {PAGES.map(([name, text]) => (
            <div key={name} className="flex h-full min-w-0 flex-col rounded-xl border border-line bg-soft/50 px-2.5 py-1.5">
              <dt className="min-w-0 break-words text-sm font-semibold leading-snug">{name}</dt>
              <dd className="mt-1 break-words text-xs leading-relaxed text-muted">{text}</dd>
            </div>
          ))}
        </dl>
        <p className="mb-2 max-w-[72ch] text-xs leading-relaxed text-ink/80 sm:text-sm">
          <strong className="text-ink">Excel:</strong> Unduh Excel artinya mengambil file dari web. Impor Excel artinya memasukkan file ke web. Template Excel adalah contoh file kosong yang kolomnya sudah benar. Sesudah memilih file, selalu periksa popup Tinjau Impor dulu sebelum menekan Impor.
        </p>
        <dl className="mb-2 grid grid-cols-[repeat(2,minmax(0,1fr))] items-stretch gap-1.5 sm:gap-2 lg:grid-cols-[repeat(4,minmax(0,1fr))]">
          {ROLES.map(([name, text]) => (
            <div key={name} className="flex h-full min-w-0 flex-col rounded-xl border border-line bg-soft/50 px-2.5 py-1.5">
              <dt className="min-w-0 break-words text-sm font-semibold leading-snug">{name}</dt>
              <dd className="mt-1 break-words text-xs leading-relaxed text-muted">{text}</dd>
            </div>
          ))}
        </dl>
        <CardGrid gap="gap-2" cols="sm:grid-cols-[repeat(2,minmax(0,1fr))]">
          <ul className="flex h-full min-w-0 flex-col gap-1 rounded-xl bg-ok-bg/60 p-2.5 text-[13px] leading-relaxed sm:text-sm">
            {DO.map((item) => (
              <li key={item} className="flex gap-2">
                <span className="font-semibold text-ok" aria-hidden="true">✓</span>
                <span className="min-w-0 break-words">{item}</span>
              </li>
            ))}
          </ul>
          <ul className="flex h-full min-w-0 flex-col gap-1 rounded-xl bg-danger-bg/60 p-2.5 text-[13px] leading-relaxed sm:text-sm">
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
              <dt className={`min-w-0 break-words ${message === "Baik" ? "font-medium text-ok" : "font-medium"}`}>{message}</dt>
              <dd className="min-w-0 break-words text-muted">{fix}</dd>
            </div>
          ))}
        </dl>
      </Section>
    </div>
  );
}
