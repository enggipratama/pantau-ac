import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { BookOpenText as PageIcon, ArrowUpRight, ClipboardList, Calculator, ShieldCheck, ListChecks, AlertTriangle, Workflow } from "lucide-react";
import { tableClass, tdClass, thClass, trClass } from "@/lib/table-style";
import { pageTitle } from "@/lib/page-title";

// Short reference table: no scroll box, so the header does not need to stick.
const headCell = thClass.replace("sticky top-0 z-20 ", "");
import type { ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { StatusBadge } from "@/components/ui";
import { CardGrid } from "@/components/viz";

export const Route = createFileRoute("/_app/panduan")({
  head: ({ matches }) => pageTitle(matches, "Panduan"),
  component: Panduan,
});

const STEPS = [
  { title: "Data master", text: "Pastikan unit, part (beserta target HM), kerusakan, dan kategori sudah terdaftar.", to: "/master", link: "Buka Master" },
  { title: "Catat", text: "Satu-satunya tempat mengisi: ganti part atau update HM. Bisa juga impor sheet INPUT dari Excel.", to: "/input", link: "Buka Catat" },
  { title: "Cek = OK", text: "Catatan yang bertabrakan ditolak saat disimpan. Yang perlu dicek muncul di Hari ini.", to: "/", link: "Buka Hari ini" },
  { title: "Otomatis", text: "Daftar Part, HM terakhir, dan jadwal ganti dihitung sendiri. Tidak ada yang perlu diketik ulang.", to: "/hm", link: "Buka HM" },
  { title: "Lihat hasil", text: "Hari ini untuk ringkasan dan grafik, Daftar untuk semua part, Tren untuk per bulan.", to: "/monitoring", link: "Buka Daftar" },
] as const;

const COLUMNS = [
  ["Umur aktual", "HM terakhir unit − HM saat ganti (minimal 0)", "Jam pakai part sampai catatan HM terakhir. Naik setiap ada update HM."],
  ["Umur perkiraan", "Umur aktual + (hari sejak HM terakhir sampai hari ini × HM per hari)", "Perkiraan jam pakai HARI INI walau HM belum di-update."],
  ["Umur riwayat", "HM ganti berikutnya − HM ganti ini (unit dan komponen sama)", "Umur NYATA part yang sudah diganti lagi. Hanya ada di baris riwayat. Bandingkan dengan SPO."],
  ["Sisa HM", "Target SPO HM − umur aktual (minimal 0)", "Sisa jam pakai sebelum part harus diganti."],
  ["Rencana ganti", "Tanggal dasar + sisa HM ÷ HM per hari", "Perkiraan tanggal ganti berikutnya. HM per hari diambil dari kategori unit (atau angka khusus unit bila diisi)."],
  ["Status", "Tanggal rencana dibanding hari ini", "Aman, Siapkan part, Segera siapkan, atau Lewat jadwal. Lihat bagian 4."],
  ["Angka utama di kartu", "Catatan HM ≤ 7 hari: umur aktual. Lebih lama: umur aktual + HM per hari × hari sejak catatan", "Satu angka per kartu dengan label aktual atau est. dan tanggal catatannya. Hanya tampilan: status dan jadwal tetap seperti Excel."],
  ["Uji HM per hari", "Kenaikan HM nyata dibanding HM per hari × jumlah hari, antara dua catatan HM berjarak ≥ 7 hari", "Selisih lebih dari 25% memunculkan label kuning Rata-rata HM/hari perlu dicek. Perbarui angka di kategori atau angka khusus unit di Master."],
] as const;

const DO = [
  "Catat hanya lewat halaman Catat (atau impor sheet INPUT).",
  "Ganti beberapa komponen sekaligus: satu catatan dengan beberapa baris komponen, tanggal dan HM sama.",
  "Update HM rutin (mingguan atau bulanan) supaya HM per hari dan jadwal akurat.",
  "Pakai saringan di Daftar dan pencarian di HM untuk mencari data.",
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
  ["OK", "Data lengkap dan konsisten."],
  ["Unit belum ada di data master", "Perbaiki ejaan CN, atau tambahkan unit di Master."],
  ["Komponen belum ada di data master", "Pilih komponen dari daftar, atau tambahkan di Master (isi target SPO HM)."],
  ["Angka HM belum diisi / tanggal tidak valid", "Lengkapi tanggal (tanggal yang benar-benar ada) dan angka HM."],
  ["Tanggal masih di depan", "Tanggal melebihi hari ini. Periksa kembali."],
  ["Angka HM lebih kecil dari catatan tanggal sebelumnya", "HM lebih kecil dari catatan atau penggantian di tanggal sebelumnya untuk unit yang sama. Cek angka HM atau tanggalnya."],
  ["Angka HM unit ini sudah dicatat di tanggal yang sama", "Sudah ada update HM untuk unit dan tanggal yang sama. Hapus salah satu."],
  ["HM beda dengan HM ganti part di tanggal yang sama", "Update HM berbeda dengan HM ganti part di tanggal yang sama. Samakan."],
  ["Kerusakan belum dipilih", "Ganti Part wajib punya alasan (kerusakan)."],
] as const;

function Section({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section id={`panduan-${n}`} className="min-w-0 scroll-mt-24 rounded-2xl border border-line bg-card p-3.5 shadow-sm sm:p-5">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-bold leading-snug text-ink sm:text-base">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-soft font-mono text-xs text-steel">{n}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Panduan() {
  return (
    <div className="min-w-0 space-y-4 sm:space-y-5">
      <header className="flex min-w-0 flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="mb-1.5 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-steel">
            <PageIcon className="h-3.5 w-3.5" aria-hidden="true" /> Dokumentasi / Panduan
          </p>
          <h1 className="text-xl font-bold tracking-tight text-ink sm:text-2xl">Panduan penggunaan</h1>
          <p className="mt-1 max-w-3xl text-xs leading-relaxed text-muted sm:text-sm">
            Alur pencatatan, perhitungan umur pakai, status komponen, dan cara menangani pesan pemeriksaan data.
          </p>
        </div>
        <div className="rounded-lg border border-line bg-card px-3 py-2 text-xs text-muted">
          <span className="font-semibold text-ink">6 bagian</span> · Panduan MEKTEK
        </div>
      </header>

      <nav aria-label="Navigasi panduan" className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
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
            <a key={item.n} href={`#panduan-${item.n}`} className="flex min-h-16 min-w-0 items-center gap-2 rounded-2xl border border-line bg-card p-2.5 text-left shadow-sm transition-colors hover:border-steel/50 hover:bg-soft sm:p-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-soft text-steel"><Icon className="h-4 w-4" aria-hidden="true" /></span>
              <span className="min-w-0 flex-1 text-[11px] font-semibold leading-snug text-ink sm:text-xs">{item.label}</span>
            </a>
          );
        })}
      </nav>

      <Section n={1} title="Alur mencatat">
        <ol className="grid items-start gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {STEPS.map((step, index) => (
            <li key={step.title} className="flex min-w-0 flex-col rounded-xl border border-line bg-soft/40 p-3.5">
              <span className="font-mono text-xs text-muted">Langkah {index + 1}</span>
              <span className="mt-1 text-sm font-semibold">{step.title}</span>
              <span className="mt-1 flex-1 text-xs text-pretty text-muted">{step.text}</span>
              <Link to={step.to} className="mt-2 inline-flex min-h-10 items-center gap-1 text-xs font-semibold text-steel underline-offset-4 hover:underline">
                {step.link} <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ol>
      </Section>

      <Section n={2} title="Dua jenis catatan (1 catatan = 1 kejadian)">
        <CardGrid gap="gap-3" cols="md:grid-cols-2">
          <div className="min-w-0 rounded-xl border border-line bg-soft/30 p-3.5">
            <h3 className="text-sm font-semibold">Ganti Part: part yang diganti</h3>
            <dl className="mt-2 grid min-w-0 grid-cols-[minmax(5rem,6.5rem)_minmax(0,1fr)] gap-x-2 gap-y-2 text-xs sm:text-sm">
              <dt className="text-muted">CN unit</dt>
              <dd>pilih dari daftar (harus ada di Master)</dd>
              <dt className="text-muted">Tanggal</dt>
              <dd>tanggal penggantian</dd>
              <dt className="text-muted">HM</dt>
              <dd>HM unit saat penggantian</dd>
              <dt className="text-muted">Komponen</dt>
              <dd>yang diganti, satu baris per komponen</dd>
              <dt className="text-muted">Kerusakan</dt>
              <dd>alasan ganti (wajib)</dd>
            </dl>
            <p className="mt-3 text-xs text-pretty text-muted">
              Contoh: DT030-0250 ganti RECEIVER DRIER dan EXPANTION VALVE tanggal 5 Sep 2026 di HM 12.019: satu catatan, dua baris komponen.
            </p>
          </div>
          <div className="rounded-lg border border-line p-3">
            <h3 className="text-sm font-semibold">Update HM: bacaan HM meter unit</h3>
            <dl className="mt-2 grid min-w-0 grid-cols-[minmax(5rem,6.5rem)_minmax(0,1fr)] gap-x-2 gap-y-2 text-xs sm:text-sm">
              <dt className="text-muted">CN unit</dt>
              <dd>pilih dari daftar</dd>
              <dt className="text-muted">Tanggal</dt>
              <dd>tanggal pembacaan HM</dd>
              <dt className="text-muted">HM</dt>
              <dd>angka HM meter</dd>
              <dt className="text-muted">Komponen</dt>
              <dd>kosongkan</dd>
            </dl>
            <p className="mt-3 text-xs text-pretty text-muted">
              Contoh: update HM semua unit tiap akhir bulan, satu catatan per unit. Makin rutin, HM per hari dan tanggal rencana makin akurat.
            </p>
          </div>
        </CardGrid>
      </Section>

      <Section n={3} title="Arti angka umur pakai dan rencana">
        <dl className="divide-y divide-line overflow-hidden rounded-xl border border-line md:hidden">
          {COLUMNS.map(([name, how, read]) => (
            <div key={name} className="px-3 py-3 even:bg-soft/30">
              <dt className="text-sm font-medium">{name}</dt>
              <dd className="mt-0.5 text-sm">{how}</dd>
              <dd className="mt-0.5 text-xs text-muted">{read}</dd>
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
                  <TableHead scope="row" className={`${tdClass} whitespace-nowrap text-left font-medium`}>{name}</TableHead>
                  <TableCell className={tdClass}>{how}</TableCell>
                  <TableCell className={`${tdClass} text-muted`}>{read}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <p className="mt-3 text-xs text-pretty text-muted">
          Catatan: pada baris riwayat (part sudah diganti lagi) umur aktual dan perkiraan tetap dihitung sampai HM terakhir unit, jadi angkanya terus
          naik. Untuk umur part riwayat pakai umur riwayat. Sisa HM tidak pernah di bawah 0, sama seperti Excel; part yang sudah lewat target dengan HM
          dicatat hari ini baru tampil Lewat jadwal mulai besok.
        </p>
      </Section>

      <Section n={4} title="Status part (dihitung dari tanggal rencana ganti)">
        <ul className="space-y-2 text-sm">
          <li className="flex flex-wrap items-center gap-2">
            <StatusBadge status="AMAN" /> Rencana ganti masih lebih dari 2 bulan lagi. Tidak perlu tindakan.
          </li>
          <li className="flex flex-wrap items-center gap-2">
            <StatusBadge status="PREPARE PART" /> Rencana ganti 2 bulan lagi atau kurang. Siapkan atau pesan part.
          </li>
          <li className="flex flex-wrap items-center gap-2">
            <StatusBadge status="URGENT PREPARE" /> Rencana ganti 1 bulan lagi atau kurang. Part harus siap, jadwalkan penggantian.
          </li>
          <li className="flex flex-wrap items-center gap-2">
            <StatusBadge status="OVERDUE" /> Tanggal rencana sudah lewat. Segera ganti, atau cek apakah HM dan data sudah di-update.
          </li>
        </ul>
        <p className="mt-3 text-xs text-pretty text-muted">
          Hari ini dan ringkasan hanya menghitung part yang masih terpasang. Part yang sudah diganti lagi menjadi riwayat. Batas bulan memakai tanggal
          yang sama: 1 bulan = sampai tanggal yang sama bulan depan.
        </p>
      </Section>

      <Section n={5} title="Boleh dan jangan">
        <CardGrid gap="gap-3" cols="md:grid-cols-2">
          <ul className="space-y-2 rounded-lg bg-ok-bg/60 p-3 text-sm">
            {DO.map((item) => (
              <li key={item} className="flex gap-2">
                <span className="font-semibold text-ok" aria-hidden="true">✓</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
          <ul className="space-y-2 rounded-lg bg-danger-bg/60 p-3 text-sm">
            {DONT.map((item) => (
              <li key={item} className="flex gap-2">
                <span className="font-semibold text-danger" aria-hidden="true">✕</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </CardGrid>
      </Section>

      <Section n={6} title="Pesan cek dan cara memperbaiki">
        <dl className="divide-y divide-line text-sm">
          {CHECKS.map(([message, fix]) => (
            <div key={message} className="grid gap-1 py-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-4">
              <dt className={message === "OK" ? "font-medium text-ok" : "font-medium"}>{message}</dt>
              <dd className="text-muted">{fix}</dd>
            </div>
          ))}
        </dl>
      </Section>
    </div>
  );
}
