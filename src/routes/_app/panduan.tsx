import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { HeaderChip, PageHeader } from "@/components/page-header";
import { BookOpenText as PageIcon, ArrowUpRight, ClipboardList, Calculator, ShieldCheck, ListChecks, AlertTriangle, Workflow } from "lucide-react";
import { tableClass, tdClass, thClass, trClass } from "@/lib/table-style";
import { pageTitle } from "@/lib/page-title";

// Short reference table: no scroll box, so the header does not need to stick.
const headCell = thClass.replace("sticky top-0 z-20 ", "");
import type { ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { SectionCard, StatusBadge } from "@/components/ui";
import { CardGrid } from "@/components/viz";

export const Route = createFileRoute("/_app/panduan")({
  head: ({ matches }) => pageTitle(matches, "Panduan"),
  component: Panduan,
});

const STEPS = [
  { title: "Data master", text: "Pastikan unit, part (beserta target HM), kerusakan, dan kategori sudah terdaftar.", to: "/master", link: "Master" },
  { title: "Catat", text: "Satu-satunya tempat mengisi: ganti part atau update HM. Bisa juga impor lembar INPUT dari Excel.", to: "/input", link: "Catat" },
  { title: "Pemeriksaan", text: "Catatan yang bertabrakan ditolak saat disimpan. Yang perlu dicek muncul di Hari ini.", to: "/", link: "Hari ini" },
  { title: "Otomatis", text: "Daftar Part, HM terakhir, dan jadwal ganti dihitung sendiri. Tidak ada yang perlu diketik ulang.", to: "/hm", link: "HM" },
  { title: "Lihat hasil", text: "Hari ini untuk ringkasan dan grafik, Daftar untuk semua part, Tren untuk per bulan.", to: "/monitoring", link: "Daftar" },
] as const;

const COLUMNS = [
  ["Umur aktual", "HM terakhir unit − HM saat ganti (minimal 0)", "Jam pakai part sampai catatan HM terakhir. Naik setiap ada update HM."],
  ["Umur perkiraan", "Umur aktual + (hari sejak HM terakhir sampai hari ini × HM per hari)", "Perkiraan jam pakai HARI INI walau HM belum di-update."],
  ["Umur riwayat", "HM ganti berikutnya − HM ganti ini (unit dan komponen sama)", "Umur NYATA part yang sudah diganti lagi. Hanya ada di baris riwayat. Bandingkan dengan SPO."],
  ["Sisa HM", "Target SPO HM − umur aktual", "Sisa jam pakai sebelum part harus diganti. Negatif berarti umur sudah melewati target."],
  ["Persen umur pakai", "Umur ÷ target SPO × 100%", "100% berarti tepat di target. Lebih dari 100% berarti part dipakai melewati target dan ditandai merah; itu bukan salah hitung."],
  ["Rencana ganti", "Tanggal dasar + sisa HM ÷ HM per hari", "Perkiraan tanggal ganti berikutnya. HM per hari diambil dari kategori unit (atau angka khusus unit bila diisi)."],
  ["Status", "Tanggal rencana dibanding hari ini", "Aman, Siapkan part, Segera siapkan, atau Lewat jadwal. Lihat bagian 4."],
  ["Angka utama di kartu", "Catatan HM ≤ 7 hari: umur aktual. Lebih lama: umur aktual + HM per hari × hari sejak catatan", "Satu angka per kartu dengan label aktual atau est. dan tanggal catatannya. Hanya tampilan: status dan jadwal tetap seperti Excel."],
  ["Uji HM per hari", "Kenaikan HM nyata dibanding HM per hari × jumlah hari, antara dua catatan HM berjarak ≥ 7 hari", "Selisih lebih dari 25% memunculkan label perhatian Rata-rata HM/hari perlu dicek. Perbarui angka di kategori atau angka khusus unit di Master."],
] as const;

const DO = [
  "Catat hanya lewat halaman Catat (atau impor lembar INPUT dari Excel).",
  "Ganti beberapa komponen sekaligus: satu catatan dengan beberapa baris komponen, tanggal dan HM sama.",
  "Update HM rutin (mingguan atau bulanan) supaya HM per hari dan jadwal akurat.",
  "Pakai filter di Daftar dan pencarian di HM untuk mencari data.",
  "Tambah unit, komponen, kerusakan, atau kategori baru di Master.",
  "Hapus atau ubah catatan yang salah dari riwayat unit; daftar dan jadwal ikut menyesuaikan.",
];

const DONT = [
  "Mengisi komponen atau kerusakan pada update HM.",
  "Mencatat unit atau komponen yang belum ada di Master.",
  "Membiarkan catatan yang perlu dicek; hasil baris itu tidak akurat.",
  "Mengimpor file dengan tanggal atau HM yang salah: satu baris salah membatalkan seluruh impor.",
];

const CHECKS = [
  ["Baik", "Data lengkap dan konsisten."],
  ["Unit belum ada di data master", "Perbaiki ejaan CN, atau tambahkan unit di Master."],
  ["Komponen belum ada di data master", "Pilih komponen dari daftar, atau tambahkan di Master (isi target SPO HM)."],
  ["Angka HM belum diisi / tanggal tidak valid", "Lengkapi tanggal (tanggal yang benar-benar ada) dan angka HM."],
  ["Tanggal masih di depan", "Tanggal melebihi hari ini. Periksa kembali."],
  ["Angka HM lebih kecil dari catatan tanggal sebelumnya", "HM lebih kecil dari catatan atau penggantian di tanggal sebelumnya untuk unit yang sama. Cek angka HM atau tanggalnya."],
  ["Angka HM unit ini sudah dicatat di tanggal yang sama", "Sudah ada update HM untuk unit dan tanggal yang sama. Hapus salah satu."],
  ["HM beda dengan HM ganti part di tanggal yang sama", "Update HM berbeda dengan HM ganti part di tanggal yang sama. Samakan."],
  ["Kerusakan belum dipilih", "Ganti Part wajib punya alasan (kerusakan)."],
] as const;

function Section({ n, title, description, children }: { n: number; title: string; description?: string; children: ReactNode }) {
  return (
    <div id={`panduan-${n}`} className="min-w-0 scroll-mt-24">
      <SectionCard description={description} title={
        <span className="flex min-w-0 items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-soft font-mono text-xs text-steel">{n}</span>
          <span className="min-w-0">{title}</span>
        </span>
      }>
        <div className="min-w-0 max-w-none text-sm leading-relaxed text-ink">{children}</div>
      </SectionCard>
    </div>
  );
}

function Panduan() {
  return (
    <div className="min-w-0 space-y-3 sm:space-y-4">
      <PageHeader icon={PageIcon} eyebrow="Panduan" title="Panduan penggunaan"
        description="Alur catat, hitung umur, status, dan pesan cek."
        actions={<>
          <HeaderChip><span className="font-semibold text-ink">6 bagian</span></HeaderChip>
        </>} />

      <nav aria-label="Navigasi panduan" className="grid min-w-0 auto-rows-fr grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        {([
          { n: 1, label: "Alur mencatat", icon: Workflow },
          { n: 2, label: "Jenis catatan", icon: ClipboardList },
          { n: 3, label: "Perhitungan", icon: Calculator },
          { n: 4, label: "Status part", icon: ShieldCheck },
          { n: 5, label: "Boleh & jangan", icon: ListChecks },
          { n: 6, label: "Pesan cek", icon: AlertTriangle },
        ]).map((item) => {
          const Icon = item.icon;
          return (
            <a key={item.n} href={`#panduan-${item.n}`} className="flex h-full min-h-12 min-w-0 items-center gap-2 rounded-2xl border border-line bg-card p-2.5 text-left transition-colors hover:border-steel/50 hover:bg-soft">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-soft text-steel sm:h-9 sm:w-9"><Icon className="h-4 w-4" aria-hidden="true" /></span>
              <span className="min-w-0 flex-1">
                <span className="block font-mono text-[11px] text-muted">Bagian {item.n}</span>
                <span className="break-words text-xs font-semibold leading-snug text-ink">{item.label}</span>
              </span>
            </a>
          );
        })}
      </nav>

      <Section n={1} title="Alur mencatat" description="Lima langkah dari data master sampai melihat hasil.">
        <ol className="grid auto-rows-fr items-stretch gap-2 sm:grid-cols-2 sm:gap-2.5 lg:grid-cols-3 xl:grid-cols-5">
          {STEPS.map((step, index) => (
            <li key={step.title} className={`flex h-full min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-soft/40 ${index === STEPS.length - 1 ? "sm:col-span-2 lg:col-span-1" : ""}`}>
              <span className="flex items-center gap-2 border-b border-line px-3 py-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-card font-mono text-xs font-semibold text-steel">{index + 1}</span>
                <span className="min-w-0 break-words text-sm font-semibold leading-snug">{step.title}</span>
              </span>
              <span className="flex-1 px-3 py-2.5 text-xs leading-relaxed text-pretty text-muted">{step.text}</span>
              <Link to={step.to} aria-label={`Buka ${step.link}`} title={`Buka ${step.link}`} className="mx-3 mb-3 mt-2 inline-flex min-h-10 items-center gap-1.5 self-start rounded-lg border border-steel/30 bg-card px-3 text-[13px] font-semibold text-steel underline-offset-4 hover:bg-soft hover:underline md:min-h-9">
                {step.link} <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ol>
      </Section>

      <Section n={2} title="Dua jenis catatan" description="1 catatan = 1 kejadian: Ganti Part / Update HM.">
        <CardGrid gap="gap-2 sm:gap-2.5" cols="sm:grid-cols-2">
          <div className="h-full min-w-0 rounded-xl border border-line bg-soft/30 p-3">
            <h3 className="text-sm font-semibold">Ganti Part</h3>
            <dl className="mt-2 grid min-w-0 grid-cols-[minmax(4.5rem,6rem)_minmax(0,1fr)] gap-x-2 gap-y-2 text-xs sm:text-sm">
              <dt className="min-w-0 break-words font-medium text-muted">CN unit</dt>
              <dd className="min-w-0 break-words">pilih dari daftar (harus ada di Master)</dd>
              <dt className="min-w-0 break-words font-medium text-muted">Tanggal</dt>
              <dd className="min-w-0 break-words">tanggal penggantian</dd>
              <dt className="min-w-0 break-words font-medium text-muted">HM</dt>
              <dd className="min-w-0 break-words">HM unit saat penggantian</dd>
              <dt className="min-w-0 break-words font-medium text-muted">Komponen</dt>
              <dd className="min-w-0 break-words">yang diganti, satu baris per komponen</dd>
              <dt className="min-w-0 break-words font-medium text-muted">Kerusakan</dt>
              <dd className="min-w-0 break-words">alasan ganti (wajib)</dd>
            </dl>
            <p className="mt-2.5 max-w-3xl text-xs text-pretty text-muted">
              Contoh: DT030-0250 ganti RECEIVER DRIER dan EXPANTION VALVE tanggal 5 Sep 2026 di HM 12.019: satu catatan, dua baris komponen.
            </p>
          </div>
          <div className="h-full min-w-0 rounded-xl border border-line bg-soft/30 p-3">
            <h3 className="text-sm font-semibold">Update HM</h3>
            <dl className="mt-2 grid min-w-0 grid-cols-[minmax(4.5rem,6rem)_minmax(0,1fr)] gap-x-2 gap-y-2 text-xs sm:text-sm">
              <dt className="min-w-0 break-words font-medium text-muted">CN unit</dt>
              <dd className="min-w-0 break-words">pilih dari daftar</dd>
              <dt className="min-w-0 break-words font-medium text-muted">Tanggal</dt>
              <dd className="min-w-0 break-words">tanggal pembacaan HM</dd>
              <dt className="min-w-0 break-words font-medium text-muted">HM</dt>
              <dd className="min-w-0 break-words">angka HM meter</dd>
              <dt className="min-w-0 break-words font-medium text-muted">Komponen</dt>
              <dd className="min-w-0 break-words">kosongkan</dd>
            </dl>
            <p className="mt-2.5 max-w-3xl text-xs text-pretty text-muted">
              Contoh: update HM semua unit tiap akhir bulan, satu catatan per unit. Makin rutin, HM per hari dan tanggal rencana makin akurat.
            </p>
          </div>
        </CardGrid>
      </Section>

      <Section n={3} title="Arti angka & rencana" description="Cara hitung dan cara membaca setiap angka.">
        <dl className="divide-y divide-line overflow-hidden rounded-xl border border-line md:hidden">
          {COLUMNS.map(([name, how, read]) => (
            <div key={name} className="grid grid-cols-[minmax(5.5rem,7rem)_minmax(0,1fr)] gap-x-3 px-3 py-2.5 even:bg-soft/30">
              <dt className="min-w-0 break-words text-[13px] font-semibold text-steel">{name}</dt>
              <dd className="min-w-0">
                <span className="block break-words text-[13px] font-medium">{how}</span>
                <span className="mt-1 block break-words text-xs leading-relaxed text-muted">{read}</span>
              </dd>
            </div>
          ))}
        </dl>
        <div className="hidden overflow-hidden rounded-xl border border-line md:block">
          <Table className={tableClass}>
            <TableHeader>
              <TableRow>
                <TableHead scope="col" className={headCell}>Nama</TableHead>
                <TableHead scope="col" className={headCell}>Cara hitung</TableHead>
                <TableHead scope="col" className={headCell}>Cara membaca</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {COLUMNS.map(([name, how, read]) => (
                <TableRow key={name} className={trClass}>
                  <TableHead scope="row" className={`${tdClass} w-[18%] min-w-0 break-words text-left align-top font-medium`} title={name}>{name}</TableHead>
                  <TableCell className={`${tdClass} w-[41%] min-w-0 break-words align-top`}>{how}</TableCell>
                  <TableCell className={`${tdClass} w-[41%] min-w-0 break-words align-top text-muted`}>{read}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <p className="mt-2.5 max-w-3xl text-xs text-pretty text-muted">
          Catatan: pada baris riwayat (part sudah diganti lagi) umur aktual dan perkiraan tetap dihitung sampai HM terakhir unit, jadi angkanya terus
          naik. Untuk umur part riwayat pakai umur riwayat. Sisa HM negatif dan persen di atas 100% sama-sama berarti part sudah melewati target SPO.
        </p>
      </Section>

      <Section n={4} title="Status part" description="Dari tanggal rencana ganti; empat status + tindakan.">
        <ul className="grid auto-rows-fr grid-cols-2 items-stretch gap-2 text-xs sm:gap-2.5 sm:text-sm">
          <li className="flex h-full min-w-0 flex-col items-start gap-1.5 rounded-xl border border-line bg-soft/30 p-3">
            <StatusBadge status="AMAN" />
            <span className="min-w-0 break-words leading-relaxed">Rencana ganti masih jauh dari ambang persiapan. Tidak perlu tindakan.</span>
          </li>
          <li className="flex h-full min-w-0 flex-col items-start gap-1.5 rounded-xl border border-line bg-soft/30 p-3">
            <StatusBadge status="PREPARE PART" />
            <span className="min-w-0 break-words leading-relaxed">Rencana ganti sudah masuk ambang persiapan. Siapkan atau pesan part.</span>
          </li>
          <li className="flex h-full min-w-0 flex-col items-start gap-1.5 rounded-xl border border-line bg-soft/30 p-3">
            <StatusBadge status="URGENT PREPARE" />
            <span className="min-w-0 break-words leading-relaxed">Rencana ganti sudah masuk ambang segera. Part harus siap, jadwalkan penggantian.</span>
          </li>
          <li className="flex h-full min-w-0 flex-col items-start gap-1.5 rounded-xl border border-line bg-soft/30 p-3">
            <StatusBadge status="OVERDUE" />
            <span className="min-w-0 break-words leading-relaxed">Tanggal rencana sudah lewat. Segera ganti, atau cek apakah HM dan data sudah di-update.</span>
          </li>
        </ul>
        <p className="mt-2.5 max-w-3xl text-xs text-pretty text-muted">
          Hari ini dan ringkasan hanya menghitung part yang masih terpasang. Part yang sudah diganti lagi menjadi riwayat. Ambang persiapan dan segera diatur admin pada aturan site, jadi batasnya bisa berbeda antar-site.
        </p>
      </Section>

      <Section n={5} title="Boleh dan jangan" description="Kebiasaan mencatat yang menjaga data tetap akurat.">
        <CardGrid gap="gap-2 sm:gap-2.5" cols="sm:grid-cols-2">
          <ul className="h-full min-w-0 space-y-1.5 rounded-xl border border-line bg-ok-bg/60 p-3 text-[13px] leading-relaxed sm:text-sm">
            {DO.map((item) => (
              <li key={item} className="flex gap-2">
                <span className="font-semibold text-ok" aria-hidden="true">✓</span>
                <span className="min-w-0 break-words">{item}</span>
              </li>
            ))}
          </ul>
          <ul className="h-full min-w-0 space-y-1.5 rounded-xl border border-line bg-danger-bg/60 p-3 text-[13px] leading-relaxed sm:text-sm">
            {DONT.map((item) => (
              <li key={item} className="flex gap-2">
                <span className="font-semibold text-danger" aria-hidden="true">✕</span>
                <span className="min-w-0 break-words">{item}</span>
              </li>
            ))}
          </ul>
        </CardGrid>
      </Section>

      <Section n={6} title="Pesan cek" description="Arti pesan dan cara memperbaikinya.">
        <dl className="divide-y divide-line overflow-hidden rounded-xl border border-line text-[13px] sm:text-sm">
          {CHECKS.map(([message, fix]) => (
            <div key={message} className="grid gap-0.5 px-3 py-2 even:bg-soft/30 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-4">
              <dt className={`min-w-0 break-words ${message === "Baik" ? "font-medium text-ok" : "font-medium"}`}>{message}</dt>
              <dd className="min-w-0 break-words text-muted">{fix}</dd>
            </div>
          ))}
        </dl>
      </Section>
    </div>
  );
}
