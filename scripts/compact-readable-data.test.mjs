import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
const file=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("Ringkas keeps part, complete CN, installation date/HM and actual/estimated remaining; extra details stay in popup",()=>{
  const m=file("src/routes/_app/monitoring.tsx");
  const preview=m.slice(m.indexOf('aria-label="Daftar monitoring part"'),m.indexOf('aria-label="Tabel monitoring part"'));
  for(const expected of ["title={part.komponen}","{part.cn}","sectionOf(part)","<PartChangeStamp part={part}/>","<RemainingHm actual={sisaHm} estimate={sisaEst}","<StatusBadge","setSelected(part)"]) assert.ok(preview.includes(expected),expected);
  assert.doesNotMatch(preview,/partPlanRateText|absolutePartTarget|Umur aktual|Target umur|Estimasi jatuh tempo|HM terakhir \|/);
  assert.match(m,/<PartDetailContent part=\{selected\}/);
  assert.match(file("src/components/part-card.tsx"),/Target HM ganti/);
});

test("all application data tables use readable auto-layout and local horizontal scroll, not a clipped fixed grid",()=>{
  for(const p of ["src/components/unit-spo-history.tsx","src/routes/_app/hm.tsx","src/routes/_app/monitoring.tsx","src/routes/_app/unit.$cn.tsx","src/routes/_app/master.tsx","src/routes/_app/karyawan.tsx","src/routes/_app/kebutuhan-part.tsx","src/components/import-review-dialog.tsx"]){
    const source=file(p);
    assert.doesNotMatch(source,/<(?:Table|table) className="[^"]*table-fixed/,p);
    assert.match(source,/<(?:Table|table) className="[^"]*table-auto/,p);
    assert.match(source,/overflow-(?:x-auto|auto)[^\n]*role="region"/,p);
  }
  assert.match(file("src/components/ui/table.tsx"),/readable-data-table[^"]*table-auto/);
  const css=file("src/styles.css");
  assert.match(css,/\.readable-data-table\s*\{table-layout:auto/);
  assert.match(css,/\.readable-data-table :is\(td\.truncate,[^}]*white-space:normal;overflow:visible;text-overflow:clip/);
  assert.match(css,/\.readable-data-table :is\(td\.font-mono,[^}]*white-space:nowrap/);
  assert.match(css,/\.readable-data-table :is\(th,td\)\.table-text-column,[\s\S]*?min-width:10rem/);
  assert.match(file("src/routes/_app/monitoring.tsx"),/table-text-column/);
  assert.match(file("src/components/ui/calendar.tsx"),/app-calendar-grid w-full table-fixed/);
});

test("labels reflect underlying count or date rather than completion or ambiguous duration",()=>{
  const need=file("src/routes/_app/kebutuhan-part.tsx");
  assert.match(need,/label="Perlu ganti" value=\{num\(overdue.length\)\}/);
  assert.doesNotMatch(need,/label="HM target tercapai"|>Pasti<\/th>/);
  const master=file("src/routes/_app/master.tsx");
  assert.match(master,/\["Catatan pekerjaan", .*data.events.filter\(\(event\) => event.problem === detail.item.nama\)/);
  assert.match(file("src/routes/_app/hm.tsx"),/>Status data HM<\/TableHead>/);
  assert.match(file("src/components/repeat-breakdown-panel.tsx"),/\{repeat.days.length\} tanggal breakdown/);
  assert.match(file("src/components/remaining-hm.tsx"),/HM per \$\{date\}/);
});

test("mobile list rows follow their own compact content without preallocating blank lines",()=>{
  const css=file("src/styles.css");
  assert.match(css,/\.mobile-record-list \{[^}]*grid-auto-rows:auto/);
  assert.match(css,/\.mobile-record-list > \[data-slot="list-row"\] \{height:auto/);
  assert.match(css,/\.monitoring-records \.monitoring-record \[data-slot="remaining-hm"\] \{font-size:14px/);
});

test("full popup facts are readable and the popup body owns scrolling",()=>{
  const css=file("src/styles.css");
  assert.match(css,/\.detail-value\s*\{[^}]*max-block-size:none;overflow:visible/);
  assert.match(css,/\.detail-card-grid\s*\{[^}]*grid-auto-rows:auto/);
  assert.match(css,/\.summary-facts-grid,\.detail-card-grid\)\s*\{[^}]*grid-auto-rows:auto/);
});
