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
    assert.match(source, /auto-cols-fr grid-flow-col/, name);
    assert.doesNotMatch(source, /basis-28/, name);
  }
  for (const name of ["src/routes/_app/master.tsx", "src/routes/_app/karyawan.tsx"]) {
    assert.doesNotMatch(file(name), /mt-2"><DeleteButton/, name);
  }
  assert.doesNotMatch(file("src/components/part-card.tsx"), /data-slot="dialog-footer" className="flex flex-wrap/);
  assert.match(file("src/components/edit-event.tsx"), /<DialogFooter>/);
});

test("HM progress fill uses the same height as mobile track", () => {
  const source = file("src/components/part-card.tsx");
  assert.match(source, /mt-1 h-2 overflow-hidden rounded-md bg-soft/);
  assert.match(source, /className=\{\x60(?:relative )?h-full rounded-md \$\{part\.status/);
  assert.doesNotMatch(source, /className=\{\x60h-2 rounded-md \$\{part\.status/);
});

test("form modal uses mobile drawer below 768px", () => {
  const source = file("src/components/ui.tsx");
  assert.match(source, /useMediaQuery\("\(min-width: 768px\)"\)/);
});

test("card sebaris sama tinggi dan clickable tanpa tombol Lihat/Ubah single", () => {
  assert.match(file("src/components/ui/card.tsx"), /flex h-full/);
  assert.match(file("src/components/ui/bento-grid.tsx"), /items-stretch/);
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
  assert.match(charts, /Tanpa target SPO/);
  assert.match(charts, /Belum ada data umur/);
  assert.match(charts, /withData\.slice\(0, 8\)/);
  const index = file("src/routes/_app/index.tsx");
  assert.match(index, /5 teratas · semua riwayat/);
  assert.match(index, /slots=\{5\}/);
});

test("opsi section hanya dari data site aktif, bukan daftar general", () => {
  const filter = file("src/components/section-filter.tsx");
  assert.doesNotMatch(filter, /const known=\["HAJU"/);
  assert.match(filter, /HANYA dari baris data site yang dipilih/);
  assert.doesNotMatch(filter, /misalnya PDL dan PPS/);
  // Backlog kosong tetap dapat opsi section site itu dari master unit.
  assert.match(file("src/routes/_app/backlog.tsx"), /sectionOptions\(\[\.\.\.items, \.\.\.data\.units\]\)/);
});

test("shared desktop controls are compact and phone touch targets are 44px", () => {
  const styles = file("src/styles.css");
  assert.match(styles, /--control-h: 34px/);
  assert.match(styles, /--control-h: 44px/);
  assert.match(styles, /\(pointer:coarse\)/);
  assert.match(file("src/components/ui.tsx"), /min-h-\[var\(--control-h\)\]/);
  assert.match(styles, /entry-actions[^\n]*bottom:calc\(69px/);
  assert.match(styles, /dialog-footer[^\n]*drawer-footer[^\n]*min-height:44px/);
});

test("panduan uses a responsive nav, safe wrapping, and table primitives", () => {
  const panduan = file("src/routes/_app/panduan.tsx");
  assert.match(panduan, /guide-layout/);
  assert.match(panduan, /Navigasi panduan/);
  assert.match(panduan, /min-w-0 flex-1 break-words text-\[13px\] font-semibold/);
  assert.match(panduan, /<dt className="min-w-0 break-words text-sm font-semibold leading-snug">\{name\}<\/dt>/);
  assert.match(panduan, /<Table className="[^"]*table-fixed/);
  assert.doesNotMatch(panduan, /table-style/);
});

test("phone monitoring and HM search appear before compact actionable status chips", () => {
  const monitoring = file("src/routes/_app/monitoring.tsx");
  const hm = file("src/routes/_app/hm.tsx");
  assert.ok(monitoring.indexOf('aria-label="Pencarian dan filter monitoring"') < monitoring.indexOf('className="compact-status-grid"'));
  assert.ok(hm.indexOf('aria-label="Pencarian dan filter HM"') < hm.indexOf('className="compact-hm-grid"'));
  assert.match(monitoring, /compareRemainingHm\(a, b, today\)/);
  assert.match(monitoring, /aria-pressed=\{search.status===id\}/);
  assert.match(hm, /aria-pressed=\{filter===id\}/);
});

test("actual HM is distinct from estimate everywhere in priorities and monitoring", () => {
  const view = file("src/components/remaining-hm.tsx");
  assert.match(view, /estimate != null \|\| status === "CEK HM"/);
  assert.match(view, /stale \? "text-ink"/);
  assert.match(view, /Estimasi, bukan pembacaan HM aktual/);
  assert.match(file("src/components/workbench.tsx"), /<RemainingHm actual=/);
  assert.match(file("src/routes/_app/monitoring.tsx"), /<SharedRemainingHm actual=/);
  assert.match(file("src/components/ui.tsx"), /"CEK HM": "hm"/);
});

test("new workbench, HM mass entry, and offline workflow are preserved", () => {
  assert.match(file("src/routes/_app/index.tsx"), /<Workbench key=/);
  const hm = file("src/routes/_app/hm.tsx");
  assert.match(hm, /<HmEntry batch\/>/);
  assert.match(hm, /<OfflineEntry\/>/);
  assert.match(file("src/routes/_app/semua-site.tsx"), /part belum berstatus/);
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
