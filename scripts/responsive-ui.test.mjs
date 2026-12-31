import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const file = (name) => readFileSync(new URL("../" + name, import.meta.url), "utf8");

test("mobile navigation is visible below 768px and icon rail starts at 768px", () => {
  const shell = file("src/components/shell.tsx");
  const styles = file("src/styles.css");
  assert.match(shell, /app-icon-rail[^\n]*md:flex/);
  assert.match(shell, /Menu utama mobile[^\n]*md:hidden/);
  assert.match(shell, /app-layout flex min-h-dvh flex-col md:flex-row/);
  assert.match(styles, /@media \(max-width: 767\.98px\)/);
  assert.match(styles, /@media \(min-width: 768px\)/);
  // Sidebar icon-only 68px (keputusan Enggi): tombol hover persegi sama sisi,
  // tidak melebar saat hover, label hanya
  // tooltip melayang dengan delay hover 500ms agar tidak menimpa saat kursor lewat.
  assert.doesNotMatch(shell, /hover:w-\[192px\]|group\/rail/);
  assert.match(shell, /app-icon-rail[^\n]*w-\[68px\]/);
  assert.match(shell, /size-\[clamp\(40px,6dvh,48px\)\]/);
  assert.doesNotMatch(shell, /h-\[clamp\(38px,6dvh,44px\)\] w-11/);
  assert.match(shell, /absolute left-full[^\n]*group-hover:opacity-100 group-hover:delay-500 group-focus-visible:opacity-100/);
});

test("settings and master tabs fit narrow screens without clipped scroll-list items", () => {
  // Pengaturan 5 tab: flex-wrap rata (PR #132). Master 4 tab pendek: 4 kolom satu baris
  // compact (tidak menumpuk 2 baris), keduanya tanpa scroll-list terpotong.
  assert.match(file("src/routes/_app/pengaturan.tsx"), /<TabsList[^\n]*grid-cols-6/);
  assert.match(file("src/routes/_app/master.tsx"), /<TabsList[^\n]*grid-cols-4/);
  for (const name of ["src/routes/_app/pengaturan.tsx", "src/routes/_app/master.tsx"]) {
    assert.doesNotMatch(file(name), /<TabsList[^\n]*overflow-x-auto/);
  }
});

test("empty filter shows readable option label not the sentinel", () => {
  const source = file("src/components/select-field.tsx");
  assert.match(source, /options\.find\(\(option\) => option\.value === value\)\?\.label/);
  assert.doesNotMatch(source, /<SelectValue\s*\/>/);
});

test("tombol popup seragam: footer sejajar sama lebar/tinggi, Hapus tidak di bawah", () => {
  for (const name of ["src/components/ui/dialog.tsx", "src/components/ui/sheet.tsx", "src/components/ui/drawer.tsx", "src/components/ui.tsx"]) {
    const source = file(name);
    assert.match(source, /actionFooterClass/, name);
    assert.doesNotMatch(source, /basis-28/, name);
  }
  assert.match(file("src/lib/button-style.ts"), /actionFooterClass = "[^"\n]*auto-cols-fr grid-flow-col/);
  for (const name of ["src/routes/_app/master.tsx", "src/routes/_app/karyawan.tsx"]) {
    assert.doesNotMatch(file(name), /mt-2"><DeleteButton/, name);
  }
  assert.doesNotMatch(file("src/components/part-card.tsx"), /data-slot="dialog-footer" className="flex flex-wrap/);
  assert.match(file("src/components/edit-event.tsx"), /<DialogFooter>/);
});

test("HM progress hanya aktual; estimasi tampil sebagai angka terpisah", () => {
  const source = file("src/components/part-card.tsx");
  assert.match(source, /mt-1 h-2 overflow-hidden rounded-md bg-soft/);
  assert.match(source, /role="img" aria-label=\{`Umur aktual/);
  assert.match(source, /className=\{`h-full rounded-md/);
  assert.match(source, /Umur \| Estimasi/);
  assert.match(source, /bukan HM aktual/);
  assert.doesNotMatch(source, /repeating-linear-gradient|estWidth|Math\.max\(1, -days\)/);
});

test("form modal uses mobile drawer below 768px", () => {
  const source = file("src/components/ui.tsx");
  assert.match(source, /useMediaQuery\("\(min-width: 768px\)"\)/);
});

test("card mengikuti tinggi isi dan clickable tanpa tombol Lihat/Ubah single", () => {
  assert.match(file("src/components/ui/card.tsx"), /flex h-auto/);
  assert.match(file("src/styles.css"), /data-layout="workspace"[^\n]*align-items:start/);
  assert.doesNotMatch(file("src/components/ui/bento-grid.tsx"), /items-stretch/);
  assert.doesNotMatch(file("src/components/part-card.tsx"), /kind="edit"/);
  assert.doesNotMatch(file("src/routes/_app/input.tsx"), /<RowAction kind="edit" label="Ubah"[^>]*onClick=\{\(\) => setEdit/);
  assert.match(file("src/components/part-card.tsx"), /aria-label=\{`Lihat semua indikator/);
  assert.doesNotMatch(file("src/components/part-card.tsx"), /kind="view"/);
  assert.match(file("src/components/ui.tsx"), /onOpen/);
});

test("grafik peringkat ringkas dan SPO 0 dikelompokkan", () => {
  const charts = file("src/components/excel-charts.tsx");
  assert.match(charts, /limit = 5/);
  assert.match(charts, /rows\.slice\(0, limit\)/);
  assert.match(charts, /di Rincian grafik/);
  assert.match(charts, /Target HM belum diisi/);
  assert.match(charts, /Belum ada umur pakai/);
  assert.match(charts, /withData\.slice\(0, 8\)/);
  const index = file("src/routes/_app/index.tsx");
  assert.match(index, /5 unit teratas · \$\{periodLabel\}/);
  assert.doesNotMatch(index, /slots=\{5\}/);
  assert.match(charts, /shown.length/);
});

test("opsi section hanya dari data site aktif, bukan daftar general", () => {
  const filter = file("src/components/section-filter.tsx");
  assert.doesNotMatch(filter, /const known=\["HAJU"/);
  assert.match(filter, /HANYA dari baris data site yang dipilih/);
  assert.doesNotMatch(filter, /misalnya PDL dan PPS/);
  // Backlog kosong tetap dapat opsi section site itu dari master unit.
  assert.match(file("src/routes/_app/backlog.tsx"), /sectionOptions\(\[\.\.\.items, \.\.\.data\.units\]\)/);
});

test("form dropdown tombol satu ukuran mengikuti tombol kecil", () => {
  const styles = file("src/styles.css");
  assert.match(styles, /--control-h: 2rem;/);
  assert.match(styles, /--control-h: 2\.25rem;/);
  assert.doesNotMatch(styles, /2\.625rem|2\.75rem|--ui-control-height:\s*44px|min-height:\s*44px/);
  const tokens = file("src/lib/button-style.ts");
  assert.match(tokens, /min-h-\[var\(--control-h\)\] px-3/);
  assert.match(tokens, /"block h-\[var\(--control-h\)\] /);
  assert.doesNotMatch(tokens, /h-10|md:h-9/);
  for (const name of ["src/components/ui.tsx", "src/components/ui/dialog.tsx", "src/components/ui/drawer.tsx", "src/components/ui/sheet.tsx"]) {
    assert.doesNotMatch(file(name), /2\.625rem|2\.75rem/, name);
  }
  assert.match(file("src/components/ui.tsx"), /\[&_input:not\(\[type=checkbox\]\)\]:!h-\[2\.25rem\] md:\[&_input:not\(\[type=checkbox\]\)\]:!h-\[2rem\]/);
  assert.doesNotMatch(file("src/components/shell.tsx"), /h-10 min-h-10|md:h-9 md:min-h-9/);
});


test("Panduan per halaman tetap kompak dan dapat dicari", () => {
  const view = file("src/routes/_app/panduan.tsx");
  const guide = JSON.parse(file("src/lib/guide-content.json"));
  assert.match(view, /lg:grid-cols-\[minmax\(0,15rem\)_minmax\(0,1fr\)\]/);
  assert.match(view, /sm:grid-cols-\[minmax\(0,1fr\)_minmax\(0,2.2fr\)\]/);
  assert.match(view, /min-w-0 break-words text-\[13px\]/);
  assert.match(view, /aria-label="Cari topik panduan"/);
  assert.match(view, /terms.every\(term => searchText\(c\).includes\(term\)\)/);
  assert.match(view, /href="\/panduan-pantau-ac.pdf" download/);
  assert.equal(new Set(guide.chapters.map(c => c.id)).size, guide.chapters.length);
  assert.ok(guide.chapters.every(c => c.intro && c.groups.length && c.example));
  for (const route of ["/", "/input", "/monitoring", "/hm", "/planning-service", "/backlog", "/kebutuhan-part", "/tren", "/master", "/karyawan", "/chat", "/pengaturan", "/semua-site"]) {
    assert.ok(guide.chapters.some(c => c.route === route), route);
  }
});

test("Panduan mencakup lima fitur operasional, grafik dan seluruh indikator KPI", () => {
  const guide = JSON.parse(file("src/lib/guide-content.json"));
  const flat = guide.chapters.flatMap(c => [c.title, ...c.groups.flatMap(g=>g.rows.map(r=>r.label))]);
  for (const title of ["Planning Service PS", "Hari ini & Detail unit | PICA", "Hari ini & Detail unit | Kontrol Pasca-Service", "Hari ini & Detail unit | Validasi data", "Hari ini | KPI Operasional"]) {
    assert.ok(flat.includes(title), title);
  }
  const kpis = [...file("src/lib/operational-kpi.ts").matchAll(/key:"[^"]+",title:"([^"]+)"/g)].map((m) => m[1]);
  assert.equal(kpis.length, 10);
  for (const title of kpis) assert.ok(flat.some(label => label === title || label.startsWith(title + " (")), title);
  for (const title of ["Perkiraan ganti", "Part masih terpasang", "Penggantian part per unit", "Catatan pekerjaan per kategori", "Rata-rata umur part vs target", "Catatan HM", "Perkiraan kebutuhan per bulan", "Riwayat angka HM unit"]) {
    assert.ok(flat.includes(title), title);
  }
});

test("bottom nav mobile: Lainnya sejajar 4 menu lain, pill simetris", () => {
  const shell = file("src/components/shell.tsx");
  // Satu kelas item untuk link dan tombol Lainnya: tinggi tetap 52px, tanpa gaya bawaan tombol.
  assert.match(shell, /h-\[52px\] min-h-\[52px\] min-w-0 w-full flex-1 appearance-none/);
  assert.match(shell, /grid-cols-\[repeat\(5,minmax\(0,1fr\)\)\]/);
  assert.match(shell, /<LayoutGrid className="h-\[18px\] w-\[18px\]" strokeWidth=\{restActive \|\| open \? 2\.3 : 1\.85\}/);
  // Menu Lainnya floating tidak diubah bentuknya.
  assert.match(shell, /Menu lainnya/);
});

test("audit: fixed status cards fill every row, 3+2 mobile and 5 desktop", () => {
  const styles=file("src/styles.css");
  assert.match(styles,/\.fixed-five-grid,\[data-slot="bento-grid"\]\[data-layout="status"\],\.dashboard-status-grid\) \{[^}]*grid-template-columns:repeat\(6,minmax\(0,1fr\)\)/);
  assert.match(styles,/\.dashboard-status-grid\) > :nth-child\(n\+4\) \{\s*grid-column:span 3/);
  assert.match(styles,/@media \(min-width:600px\) \{\s*:is\(\.fixed-five-grid[^}]*grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/);
  assert.match(styles,/\.dashboard-status-grid\) > :nth-child\(n\+4\) \{\s*grid-column:auto/);
  assert.doesNotMatch(styles,/\.status-kpi-grid/);
  const site=file("src/routes/_app/semua-site.tsx");
  assert.match(site,/part dengan status/);
  assert.match(site,/total.partAktif-total.aman-total.prepare-total.urgent-total.cekHm-total.overdue/);
  assert.match(site,/pageCount > 1/);
});
test("audit: mobile search precedes status cards, Excel popup preserves exports", () => {
  const mon=file("src/routes/_app/monitoring.tsx"), hm=file("src/routes/_app/hm.tsx");
  assert.ok(mon.indexOf('aria-label="Pencarian dan filter monitoring"') < mon.indexOf('aria-label="Ringkasan status part"'));
  assert.ok(hm.indexOf('aria-label="Pencarian dan filter HM"') < hm.indexOf('aria-label="Ringkasan HM"'));
  assert.match(mon,/<ActionPopoverContent/);
  assert.match(mon,/parts=\{ordered\}/);
  assert.match(mon,/all=\{\{ parts, events \}\}/);
});
test("audit: actual and estimated HM retain separate semantics", () => {
  const view=file("src/components/remaining-hm.tsx");
  assert.match(view,/estimate != null \|\| status === "CEK HM"/);
  assert.match(view,/stale \? "text-ink"/);
  assert.match(view,/Estimasi, bukan pembacaan HM aktual/);
  assert.match(file("src/routes/_app/monitoring.tsx"),/<RemainingHm actual=/);
  assert.match(file("src/components/ui.tsx"),/"CEK HM": "hm"/);
});
test("audit: form natural height and sticky save above mobile navigation", () => {
  const form=file("src/routes/_app/input.tsx");
  assert.match(form,/<BentoGrid layout="workspace" className="entry-layout">/);
  assert.match(form,/className="entry-form[^"]*flex min-w-0/);
  assert.match(form,/entry-save-bar/);
  assert.match(form,/title="Hapus draf\?"/);
  const styles=file("src/styles.css");
  assert.match(styles,/entry-save-bar[^\n]*bottom:calc\(69px/);
  assert.doesNotMatch(styles,/min-height:44px!important/);
});
test("audit: dashboard remains the original priority and statistics flow", () => {
  const dash=file("src/routes/_app/index.tsx");
  assert.match(dash,/dashboard-priority/);
  assert.match(dash,/dashboard-actions/);
  assert.match(dash,/dashboard-quick/);
  assert.match(file("src/styles.css"),/\.dashboard-quick \{ order:3; \}/);
  assert.doesNotMatch(dash,/<Workbench/);
  assert.match(file("src/routes/_app/pengaturan.tsx"),/Section title="Logo dan ikon website"/);
});


test("Karyawan: daftar dan aktivitas mengikuti tinggi isi, bukan tinggi kolom sebelah", () => {
  const src=file("src/routes/_app/karyawan.tsx");
  assert.match(src, /<SectionCard title="Daftar karyawan">/);
  assert.match(src, /<SectionCard title="Verifikasi mekanik"[^>]*className="h-auto"/);
  assert.match(src, /<SectionCard title="Pekerjaan mekanik"[^>]*className="h-auto"/);
  assert.match(src, /flex min-w-0 flex-col gap-2 lg:col-span-5"><SectionCard title="Verifikasi mekanik"/);
  assert.match(src, /<BentoGrid layout="workspace">/);
  assert.match(src, /flex min-w-0 flex-col gap-2 lg:col-span-7/);
});


test("Unit per bagian menuju riwayat lengkap dan Data Master membawa filter",()=>{
  const dash=file("src/routes/_app/index.tsx"),panel=file("src/components/section-unit-panel.tsx"),master=file("src/routes/_app/master.tsx");
  assert.match(dash,/<SectionUnitPanel units=\{units\} events=\{events\} parts=\{parts\}/);
  assert.match(panel,/to="\/unit\/\$cn"/);
  assert.match(panel,/search=\{\{ section:group.name \}\}/);
  assert.match(master,/section: typeof search.section/);
  assert.match(master, /Riwayat lengkap unit/);
  assert.doesNotMatch(dash,/part belum aman|Unit tersering ganti/i);
  assert.match(dash,/rankAllPartRows/);
});

test("filter tidak diulang sebagai chip di halaman; semua deep-link filter ada di dialog",()=>{
  const routes=["index","monitoring","hm","tren","kebutuhan-part","semua-site","chat","pengaturan"];
  for(const route of routes) assert.doesNotMatch(file(`src/routes/_app/${route}.tsx`),/<ChipRow/,route);
  const dashboard=file("src/routes/_app/index.tsx");
  assert.match(dashboard,/actions=\{<div aria-label="Filter Section hari ini"/);
  assert.doesNotMatch(dashboard,/Filter bagian hari ini/i);
  const monitor=file("src/routes/_app/monitoring.tsx");
  for(const label of ["Bulan jatuh tempo","Bulan pemasangan","Cakupan grafik"])assert.ok(monitor.includes(label));
  assert.match(monitor,/month:draft.month\|\|undefined, pasang:draft.pasang\|\|undefined, scope:draft.scope\|\|undefined/);
  assert.match(monitor,/filterTriggerLabel\(advancedLabels\)/);
});

test("card aktivitas, tindak lanjut dan form tinggi isi sendiri",()=>{
  assert.match(file("src/routes/_app/index.tsx"),/aria-label="Riwayat dan pemeriksaan catatan" className="grid min-w-0 items-start/);
  assert.match(file("src/components/data-validation-panel.tsx"),/<SectionCard className="h-auto panel-list-card"/);
  const validation=file("src/components/data-validation-panel.tsx");
  assert.match(validation,/compact-record-grid compact-record-grid--four/);
  assert.match(validation,/actions=\{rows.length>0\?<PanelListControls filter=/);
  assert.match(validation,/pagination=\{visible.length>sizes\[0\]\?<PageControls/);
  assert.doesNotMatch(validation,/lg:col-start-[23] lg:row-start-1/);
  assert.match(file("src/routes/_app/index.tsx"),/dashboard-actions grid min-w-0 items-start/);
  assert.match(file("src/routes/_app/input.tsx"),/title="Unit dan HM" className="h-auto"/);
});

test("popup sesi memakai footer standar dan inset bawah tidak terpotong", () => {
  const idle = file("src/components/idle-session.tsx");
  const styles = file("src/styles.css");
  assert.match(idle, /size="sm"/);
  assert.match(idle, /<DialogFooter>/);
  assert.match(idle, /className=\{btnSecondary\}/);
  assert.match(idle, /className=\{btnPrimary\}/);
  assert.doesNotMatch(styles, /bottom: calc\(-0\.625rem/);
  assert.doesNotMatch(styles, /\[data-slot="dialog-body"\] \{ padding-bottom: 0; \}/);
  assert.match(styles, /:not\(:has\(\[data-slot="dialog-footer"\], \[data-slot="form-actions"\]\)\) \{\s*padding-bottom: 0\.625rem/);
});


test("rincian riwayat ganti bukan grafik; tindak lanjut memakai jumlah status nyata", () => {
  const detail=file("src/components/chart-detail-popup.tsx");
  const index=file("src/routes/_app/index.tsx");
  const rows=file("src/lib/chart-detail.ts");
  assert.doesNotMatch(detail, /pct\(|width:|Persen dari total/);
  assert.match(detail, /Pilih \$\{groupLabel/);
  assert.match(rows, /p\.aktif && p\.unitStatus!=="Nonaktif" && mode !== "history"/);
  assert.match(index, /"history",true,undefined,"catatan ganti"/);
  assert.doesNotMatch(index, /<StackMeter|Batang: part terhitung/);
  assert.match(index, /row\.counts\[status\]\.toLocaleString/);
  assert.match(index, /row\.unclassified\.toLocaleString/);
});

test("tindak lanjut: kolom angka sejajar, rincian status tetap dapat dibuka", () => {
  const dashboard=file("src/routes/_app/index.tsx");
  const card=dashboard.slice(dashboard.indexOf("function RankCard("),dashboard.indexOf("function PartList("));
  assert.match(card, /const columns = "grid grid-cols-/);
  assert.equal((card.match(/\$\{columns\}/g)||[]).length,2);
  assert.doesNotMatch(card, /<StatusTile|flex-wrap|<StackMeter/);
  assert.match(card, /Tindak<br\/>lanjut/);
  assert.match(card, /Part<br\/>terpasang/);
  assert.match(card, /Data belum<br\/>lengkap/);
  assert.match(card, /onClick=\{\(\)=>onPick\(row.name\)\}/);
  assert.match(file("src/components/chart-detail-popup.tsx"),/row\.status === null/);
});

test("data belum lengkap menjelaskan penyebab per part dan filter sesuai status aktual", () => {
  const labels=file("src/lib/part-data-label.ts");
  const monitor=file("src/routes/_app/monitoring.tsx");
  const detail=file("src/components/chart-detail-popup.tsx");
  assert.match(labels,/HM saat ganti belum diisi/);
  assert.match(labels,/Target umur part belum diisi/);
  assert.match(labels,/Rata-rata HM\/hari belum diisi/);
  assert.match(monitor,/if \(!part.aktif\s*\|\|\s*!activeUnitCodes\.has\(part.cn\)\) return false;\s*if \(search.status === "data"\) return part.status == null;/);
  assert.match(detail,/Data yang kurang/);
  assert.match(detail,/r.fixData/);
  assert.match(file("src/routes/_app/hm.tsx"),/row.reason/);
  assert.doesNotMatch(file("src/lib/ui-notifications.ts"),/Lewat jadwal ganti|jadwal ≤1 bulan/);
});

test("compact mobile KPI keeps measurement unit visible while hiding long hints", () => {
  const cards = file("src/components/ui/kpi-card.tsx");
  const styles = file("src/styles.css");
  assert.match(cards, /data-slot="kpi-unit"[^>]*>\{unit\}/);
  assert.match(styles, /\.compact-filter-kpi>span>span:nth-child\(2\)>span:not\(\[data-slot="kpi-unit"\]\)\s*\{\s*display:none/);
  assert.doesNotMatch(styles, /\.compact-filter-kpi>span>span:nth-child\(2\)>span\s*\{\s*display:none/);
  assert.match(file("src/routes/_app/hm.tsx"), /className="compact-filter-kpi".*unit="unit"/);
  assert.match(file("src/routes/_app/monitoring.tsx"), /className="compact-filter-kpi".*unit="part"/);
});

test("verification scroll confines hidden select labels to their own scroll region", () => {
  assert.match(file("src/routes/_app/karyawan.tsx"), /data-slot="mechanic-review-list" className="relative[^"]*md:overflow-y-auto/);
  assert.match(file("src/components/select-field.tsx"), /hideLabel \? "relative" : ""/);
});

test("notification count uses a solid, high-contrast badge", () => {
  assert.match(file("src/components/shell.tsx"), /rounded-full bg-amber[^"]*text-white[^"]*ring-2/);
  const css = file("src/styles.css");
  const color = css.match(/--color-amber:\s*(#[\da-f]{6})/i)?.[1];
  assert.ok(color);
  const linear = (v) => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
  const rgb = color.slice(1).match(/../g).map((v) => linear(parseInt(v, 16)/255));
  const luminance = .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2];
  assert.ok(1.05 / (luminance + .05) >= 4.5);
});

test("chat reactions stay below bubbles and actions wrap without stretching the bubble", () => {
  assert.doesNotMatch(file("src/components/ui/bubble.tsx"), /-mt-1\.5|-mb-1\.5/);
  assert.match(file("src/components/chat-reactions.tsx"), /chat-reaction-pill[^"]*rounded-full/);
  assert.match(file("src/routes/_app/chat.tsx"), /flex min-w-0 max-w-full flex-wrap items-center gap-x-2 gap-y-1 pt-1/);
  assert.match(file("src/styles.css"), /\.app-workspace \.chat-reaction-pill\[aria-pressed="true"\]:not\(:disabled\)\s*\{\s*box-shadow: none/);
});

test("calendar keeps a compact native seven-column grid isolated from data table formatting", () => {
  const calendar = file("src/components/ui/calendar.tsx");
  const css = file("src/styles.css");
  assert.match(calendar, /month_grid: "app-calendar-grid w-full table-fixed/);
  assert.doesNotMatch(calendar, /(?:weekdays|week): "flex"/);
  assert.match(calendar, /day_button:\s*"app-calendar-day[^"]*w-full/);
  assert.match(calendar, /nav: "[^"]*top-0[^"]*h-\[var\(--control-h\)\]/);
  assert.match(css, /:where\(table:not\(\.app-calendar-grid\)\) thead th/);
  assert.match(css, /:where\(table:not\(\.app-calendar-grid\)\) tbody tr:nth-child\(even\)/);
  assert.doesNotMatch(css, /^\s*(?:thead|tbody|tfoot)\s+(?:tr|td|th)/m);
});

test("calendar day state fills have a three pixel visual gap without shrinking hit areas", () => {
  const calendar = file("src/components/ui/calendar.tsx");
  assert.match(calendar, /app-calendar-day inline-flex h-9 w-full[^"]*bg-clip-content p-\[1\.5px\]/);
  assert.match(calendar, /today: "[^"]*outline-offset-\[-2px\]/);
});

test("daftar pendek mengikuti ruang tersedia dan tidak melebar satu baris penuh",()=>{
  const dashboard=file("src/routes/_app/index.tsx");
  const charts=file("src/components/excel-charts.tsx");
  const input=file("src/routes/_app/input.tsx");
  const settings=file("src/routes/_app/pengaturan.tsx");
  const trends=file("src/routes/_app/tren.tsx");
  assert.match(dashboard,/aria-label="Riwayat dan pemeriksaan catatan" className="grid min-w-0 items-start gap-2 grid-cols-1"/);
  for(const source of [charts,input,settings,trends,file("src/routes/_app/planning-service.tsx"),file("src/routes/_app/master.tsx"),file("src/routes/_app/backlog.tsx"),file("src/routes/_app/monitoring.tsx"),file("src/routes/_app/unit.$cn.tsx"),file("src/components/post-service-panel.tsx"),file("src/components/repeat-breakdown-panel.tsx"),file("src/components/section-unit-panel.tsx")]) {
    assert.match(source,/compact-record-grid|CompactRecordGrid/);
  }
  assert.match(input,/entry-history-list compact-record-grid/);
  assert.doesNotMatch(file("src/components/compact-record-grid.tsx"),/ResizeObserver|gridRowEnd/);
  assert.doesNotMatch(file("src/styles.css"),/\.packed-record-grid/);
  const css=file("src/styles.css");
  assert.match(css,/\.compact-record-grid\s*\{[^}]*grid-template-columns: repeat\(auto-fill[^;]*;[^}]*grid-auto-rows: auto;[^}]*align-items: stretch;/);
  assert.match(css,/\.compact-record-grid > \*\s*\{[^}]*max-width: 100%;[^}]*height: 100%;/);
  assert.doesNotMatch(input,/entry-history-list[^"]*lg:grid-cols-1/);
  assert.match(settings,/<SessionSecurity data=\{data\}\/>\s*<DeviceLimits\/>/);
  assert.match(trends,/aria-label="Mekanik dan laporan"/);
});

test("Planning PS groups schedule rows and baseline cards without masonry staggering",()=>{
  const ps=file("src/routes/_app/planning-service.tsx");
  assert.match(ps,/withBaseline=visible\.filter\(r=>r\.last!=null\),withoutBaseline=visible\.filter\(r=>r\.last==null\)/);
  assert.match(ps,/aria-label="Unit dengan acuan PS"/);
  assert.match(ps,/aria-label="Unit tanpa acuan PS"/);
  assert.match(ps,/data-slot="ps-record"/);
  assert.match(ps,/data-slot="ps-identity" className="min-w-0 space-y-0.5"/);
  assert.match(ps,/<BadgeGroup><Badge tone=\{statusTone/);
  assert.doesNotMatch(ps,/flex-col items-end gap-0\.5/);
  assert.match(file("src/styles.css"),/@container ps-schedule \(min-width: 68rem\)/);
  assert.doesNotMatch(ps,/<CompactRecordGrid/);
});

test("dropdown options share compact gaps and do not show redundant hover tooltips", () => {
  const tokens = file("src/lib/button-style.ts");
  const select = file("src/components/ui/select.tsx");
  const combo = file("src/components/combobox.tsx");
  assert.match(tokens, /dropdownOptionClass = "[^"]*min-h-9[^"]*mb-1\.5 last:mb-0[^"]*md:min-h-8/);
  assert.match(select, /cn\(dropdownOptionClass,/);
  assert.match(combo, /className=\{dropdownOptionClass\}/);
  assert.match(select, /BaseSelect\.List className="[^"]*p-2"/);
  assert.doesNotMatch(select, /BaseSelect\.ItemText[^>]*title=/);
  assert.doesNotMatch(combo, /BaseCombobox\.Item[^>]*title=/);
});

test("Karyawan uses shared DatePicker with month/year selection and clearable optional dates", () => {
  const employee = file("src/routes/_app/karyawan.tsx");
  const picker = file("src/components/date-picker.tsx");
  const calendar = file("src/components/ui/calendar.tsx");
  assert.doesNotMatch(employee, /<Input type="date"/);
  assert.match(employee, /<DatePicker label="Tanggal lahir"[^>]*monthYear clearable/);
  assert.match(employee, /<DatePicker label="Exp permit"[^>]*monthYear clearable/);
  assert.match(picker, /captionLayout=\{monthYear\?"dropdown":"label"\}/);
  assert.match(picker, /Kosongkan tanggal/);
  assert.match(calendar, /MonthsDropdown: CalendarMonthsDropdown/);
  assert.match(calendar, /YearsDropdown: CalendarYearsDropdown/);
  assert.match(calendar, /<SelectTrigger aria-label=\{year\?"Tahun kalender":"Bulan kalender"\}/);
});

test("popup use one native vertical scroll surface; KPI and PS history cannot disable it", () => {
  const modal = file("src/components/ui.tsx");
  assert.doesNotMatch(modal, /scrollList|overflow-y-hidden/);
  assert.match(modal, /<DialogBody>\{children\}<\/DialogBody>/);
  assert.match(modal, /<DrawerBody>\{children\}<\/DrawerBody>/);
  for (const [name, slot] of [["dialog","dialog-body"],["drawer","drawer-body"],["alert-dialog","alert-dialog-body"],["sheet","sheet-body"]]) {
    assert.match(file("src/components/ui/"+name+".tsx"), new RegExp('data-slot="'+slot+'"[^\n]*min-h-0[^\n]*overflow-y-auto'), name);
  }
  for (const name of ["src/components/operational-kpi-panel.tsx","src/routes/_app/planning-service.tsx","src/components/chart-detail-popup.tsx","src/components/section-unit-panel.tsx","src/components/excel-charts.tsx"]) {
    assert.doesNotMatch(file(name), /scrollList/, name);
  }
  assert.match(file("src/components/confirm-dialog.tsx"), /<AlertDialogBody><AlertDialogDescription>/);
  const settings = file("src/routes/_app/pengaturan.tsx");
  assert.equal((settings.match(/<AlertDialogContent>/g) ?? []).length, (settings.match(/<AlertDialogBody><form/g) ?? []).length);
  assert.match(file("src/components/ui/popover.tsx"), /max-h-\[min\(calc\(100dvh-1rem\),var\(--available-height,90dvh\)\)\][^\n]*overflow-y-auto/);
  assert.match(file("src/components/ui/select.tsx"), /BaseSelect\.List className="min-h-0 flex-1 overflow-y-auto/);
});

test("grafik dashboard dan rincian memakai periode dan Section yang sama",()=>{
  const dashboard=file("src/routes/_app/index.tsx"),trend=file("src/routes/_app/tren.tsx"),kpi=file("src/components/operational-kpi-panel.tsx"),backlog=file("src/routes/_app/backlog.tsx");
  assert.match(dashboard,/parts\.filter\(p=>matchesPeriod\(p\.tglGanti,period\)\)/);
  assert.match(dashboard,/rankAllPartRows\(periodParts/);
  assert.match(dashboard,/rankWorkCategoryActivities\(periodEvents\)/);
  assert.match(dashboard,/lifetimeVsSpo\(lifetimeParts, periodComponents/);
  assert.match(dashboard,/periodParts\.filter\(p=>p\.cn===row\.name\)/);
  assert.match(dashboard,/lifetimeParts\.filter\(p=>p\.komponen===row\.komponen/);
  assert.match(dashboard,/to="\/monitoring" search=\{\{section:selectedSections/);
  assert.match(trend,/monthDayCounts\(hmDates,year,monthNum\)/);
  assert.match(trend,/\(hm\?hmEvents:events\.filter/);
  assert.match(trend,/OperationalReport selectedSections=\{selectedSections\} komponen=\{komponen\}/);
  assert.match(kpi,/section:selectedSections\.join/);
  assert.match(backlog,/section: typeof search.section/);
});


test("preview collections, comparable KPIs and popup facts use stable tracks without clipping long details",()=>{
  const css=file("src/styles.css"),kpi=file("src/components/operational-kpi-panel.tsx"),part=file("src/components/part-card.tsx"),charts=file("src/components/chart-detail-popup.tsx");
  assert.match(css,/\.compact-record-grid\s*\{[^}]*grid-auto-rows: auto;/);
  assert.match(css,/\.settings-collection\s*\{[^}]*auto-fill/);
  assert.doesNotMatch(css,/\.settings-collection:has\(>:only-child\)|\.site-comparison-grid\.site-single/);
  assert.match(kpi,/equal-card-grid grid min-w-0 grid-cols-2 items-stretch/);
  assert.match(css,/\.detail-value\s*\{[^}]*max-block-size:none;overflow:visible/);
  assert.match(part,/className="detail-value" title=\{value\} tabIndex=/);
  assert.match(charts,/detail-card-grid popup-record-list gap-1.5/);
  assert.match(css,/\.mobile-record-list\s*\{[^}]*grid-auto-rows:auto/);
});


test("header controls and page-sized card families avoid phantom tracks",()=>{
  const post=file("src/components/post-service-panel.tsx");
  const validation=file("src/components/data-validation-panel.tsx");
  const css=file("src/styles.css");
  for(const component of [post,validation]){
    assert.match(component,/actions=\{rows.length>0\?<PanelListControls filter=/);
    assert.match(component,/pagination=\{visible.length>sizes\[0\]\?<PageControls/);
    assert.match(component,/compact-record-grid--four/);
    assert.doesNotMatch(component,/lg:grid-cols-\[minmax\(0,1fr\)_auto_auto\]/);
  }
  assert.match(post,/panel-metric-grid/);
  assert.match(validation,/catatan perlu dicek · .*unit master perlu dicek/);
  for(const fileName of ["repeat-breakdown-panel","operational-kpi-panel","section-unit-panel"]){
    assert.match(file("src/components/"+fileName+".tsx"),/<PanelListControls/);
  }
  assert.match(file("src/components/excel-charts.tsx"),/compact-record-grid--five/);
  assert.match(file("src/components/section-unit-panel.tsx"),/compact-record-grid--five/);
  assert.match(css,/\.compact-record-grid--five\s*\{[^}]*calc\(\(100% - 1.5rem\) \/ 5\)/);
  assert.match(css,/@container panel-list \(min-width: 70rem\)/);
  assert.match(css,/@container panel-list \(max-width: 42rem\)/);
  assert.match(css,/\.ui-field-trigger\s*\{ justify-content:space-between; text-align:left; \}/);
});

test("badge heading and employee permit never sit inside a clipped text preview", () => {
  const ui=file("src/components/ui.tsx"), styles=file("src/styles.css");
  const validation=file("src/components/data-validation-panel.tsx"),employee=file("src/routes/_app/karyawan.tsx");
  assert.match(ui,/data-slot="section-card-heading"[^\n]*flex-wrap items-center/);
  assert.match(ui,/typeof title==="string"&&"line-clamp-2"/);
  assert.match(validation,/Validasi data<\/span>\} titleBadge=\{<Badge/);
  assert.match(ui,/data-slot="list-row-meta-detail"[^\n]*\{metaDetail\}/);
  assert.match(employee,/metaDetail=\{admin&&biodataReady\?<PermitLine/);
  assert.match(styles,/\[data-slot="list-row-meta-detail"\] \{min-block-size:0;overflow:visible/);
  assert.match(styles,/:has\(\[data-slot="badge"\]\) \{\s*display:block;\s*-webkit-line-clamp:unset;\s*overflow:visible/);
});

test("panel filter and paging use one compact row when space permits", () => {
  const styles=file("src/styles.css"),pager=file("src/components/ui/page-controls.tsx");
  assert.match(pager,/compact\? "true":undefined/);
  assert.match(pager,/\$\{perPage\}\/hlm/);
  assert.match(pager,/\$\{noun\} per halaman/);
  assert.match(styles,/@container panel-list \(max-width: 22\.5rem\)/);
  assert.match(styles,/flex:1 1 10\.25rem; width:auto;min-width:min\(100%,10\.25rem\)/);
  for(const name of ["data-validation-panel","post-service-panel","repeat-breakdown-panel","operational-kpi-panel","section-unit-panel"]){
    assert.match(file("src/components/"+name+".tsx"),/<PageControls compact page=/);
  }
});


test("fixed summary facts fill complete rows without changing paginated record widths", () => {
  const styles=file("src/styles.css");
  assert.match(styles,/\.summary-facts-grid > :last-child:nth-child\(odd\) \{grid-column:1\/-1/);
  assert.match(styles,/\.summary-facts-grid:has\(> :nth-child\(14\):last-child\) > :nth-child\(n\+13\) \{grid-column:span 3/);
  assert.match(styles,/\.unit-summary:has\(> :nth-child\(2\):last-child\) \{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  for(const name of ["src/components/chart-detail-popup.tsx","src/components/import-review-dialog.tsx","src/components/part-card.tsx","src/routes/_app/master.tsx","src/routes/_app/hm.tsx","src/routes/_app/input.tsx","src/routes/_app/karyawan.tsx","src/routes/_app/pengaturan.tsx","src/routes/_app/planning-service.tsx","src/routes/_app/semua-site.tsx","src/routes/_app/unit.$cn.tsx"]){
    assert.match(file(name),/summary-facts-grid/,name);
  }
  assert.match(file("src/routes/_app/karyawan.tsx"),/className="fixed-five-grid"/);
  for(const name of ["src/components/data-validation-panel.tsx","src/components/post-service-panel.tsx","src/components/section-unit-panel.tsx"]){
    assert.match(file(name),/compact-record-grid--/);
    assert.doesNotMatch(file(name),/fixed-five-grid/);
  }
});

test("tanggal ganti dan HM ganti selalu tersedia pada preview part serta tabel",()=>{
 const monitoring=file("src/routes/_app/monitoring.tsx"),part=file("src/components/part-card.tsx"),dash=file("src/routes/_app/index.tsx"),stamp=file("src/components/part-change-stamp.tsx");
 assert.match(monitoring,/Tanggal ganti<\/TableHead>/);
 assert.match(monitoring,/<PartChangeStamp part=\{part\} stacked\/>/);
 assert.match(monitoring,/metaDetail=\{<div[\s\S]*?<PartChangeStamp part=\{part\}\/>/);
 assert.match(part,/<PartChangeStamp part=\{part\}/);
 assert.match(dash,/<PartChangeStamp part=\{row\}/);
 assert.match(stamp,/formatDate\(part\.tglGanti\)/);
 assert.match(stamp,/formatHm\(part\.hmGanti\)/);
 assert.doesNotMatch(stamp,/part\.tglPlan|part\.tglHm/);
 assert.match(monitoring,/formatDate\(part\.tglHm\)/);
 assert.match(monitoring,/formatDate\(part\.tglPlan\)/);
});

test("rincian dan tabel agregat menampilkan angka sumber yang penting",()=>{
 const chart=file("src/lib/chart-detail.ts"),popup=file("src/components/chart-detail-popup.tsx"),needs=file("src/routes/_app/kebutuhan-part.tsx");
 assert.match(chart,/label:"Tanggal ganti",value:formatDate\(p\.tglGanti\)/);
 assert.match(chart,/label:"HM ganti",value:hmText\(p\.hmGanti\)/);
 assert.match(popup,/r\.facts\.map\(f=>/);
 assert.match(needs,/scope="col" className="h-10[^"]*" title="Estimasi periode \(part\)">Estimasi/);
 assert.match(needs,/"Tanggal ganti","HM saat ganti \(HM\)","HM terakhir \(HM\)"/);
 for (const name of ["src/routes/_app/hm.tsx","src/routes/_app/master.tsx","src/routes/_app/input.tsx","src/routes/_app/unit.$cn.tsx"]) assert.match(file(name),/metaDetail=/);
 assert.match(file("src/routes/_app/karyawan.tsx"),/data-slot="permit-summary"[^\n]*Exp \| /);
 assert.match(file("src/routes/_app/planning-service.tsx"),/PS terakhir \|/);
 assert.match(file("src/routes/_app/backlog.tsx"),/Tanggal ganti aktual/);
});

test("all multi-select controls share one accessible dropdown, historical selections and common menu tokens", () => {
  const shared = file("src/components/multi-picker.tsx");
  for (const name of ["src/components/section-filter.tsx","src/components/ps-mechanic-multi-picker.tsx","src/components/mechanic-picker.tsx","src/routes/_app/monitoring.tsx"]) {
    const source=file(name);
    assert.match(source, /<MultiPicker\b/, name);
    assert.doesNotMatch(source, /BaseCombobox\.Root|aria-multiselectable/, name);
  }
  assert.match(shared, /<BaseCombobox\.Root\s+items=\{items\}\s+multiple/);
  assert.match(shared, /choicePopupClass/);
  assert.match(shared, /value\.filter\(v => !options\.some/);
  assert.match(shared, /Atur ulang/);
  assert.match(shared, /Selesai/);
  assert.match(shared, /preventBaseUIHandler/);
  assert.match(file("src/components/combobox.tsx"), /choicePopupClass/);
  assert.match(file("src/components/ui/select.tsx"), /choicePopupClass/);
});
test("application forms use shared textarea, checkbox, selects and date clear actions", () => {
  for (const name of ["src/routes/_app/planning-service.tsx","src/routes/_app/backlog.tsx","src/routes/_app/pengaturan.tsx","src/routes/_app/monitoring.tsx","src/routes/_app/chat.tsx","src/components/repeat-breakdown-panel.tsx","src/components/post-service-panel.tsx","src/components/import-review-dialog.tsx","src/components/edit-event.tsx"]) {
    const source=file(name);
    assert.doesNotMatch(source, /<select\b|<textarea\b|<input\b[^\n]*type="checkbox"/, name);
  }
  assert.match(file("src/routes/_app/pengaturan.tsx"), /<SelectField key=\{item.key\}/);
  assert.match(file("src/routes/_app/planning-service.tsx"), /<DatePicker label="Tanggal rencana \(opsional\)"[^>]*clearable/);
  assert.match(file("src/routes/_app/backlog.tsx"), /<DatePicker label=\{label\}[^>]*clearable/);
  for(const name of ["post-service-panel","repeat-breakdown-panel","data-validation-panel"])assert.match(file(`src/components/${name}.tsx`), /<DialogFooter>/);
  assert.match(file("src/components/ui.tsx"),/recordActionClass/);
});

test("monitoring and chat use shared tabs, segment and switch controls",()=>{
 const monitoring=file("src/routes/_app/monitoring.tsx");
 const chat=file("src/routes/_app/chat.tsx");
 assert.match(monitoring, /<TabsList aria-label="Menu monitoring"/);
 assert.match(monitoring, /SegmentedControl<"kartu"\|"tabel"\|"ringkas"> label="Tampilan data"/);
 assert.match(chat, /<SegmentedControl label="Pilih daftar chat"/);
 assert.match(chat, /<Switch aria-label="Bagikan kota saya \(IP\)"/);
 assert.match(file("src/routes/_app/pengaturan.tsx"), /<Switch aria-label="Keluar otomatis setelah tidak aktif"/);
});

test("website settings compress preview, assets and sessions by card width",()=>{
  const css=file("src/styles.css"),settings=file("src/routes/_app/pengaturan.tsx"),limits=file("src/components/device-sessions.tsx");
  assert.match(css,/\.settings-website-column\{container-type:inline-size;min-width:0;/);
  assert.match(css,/\.website-loading-grid\{grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\)/);
  assert.match(css,/\.website-loading-preview\{[^}]*height:6\.9rem/);
  assert.match(css,/\.website-device-fields\[data-slot="form-grid"\]\{grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
  assert.match(settings,/website-loading-grid/);
  assert.match(settings,/website-asset-row/);
  assert.match(settings,/website-header-preview/);
  assert.match(limits,/<SectionCard title="Batas sesi login"/);
  assert.match(limits,/<FormActions><Button type="submit"/);
});
