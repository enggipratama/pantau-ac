import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const file=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const css=file("src/styles.css");
test("site cards with zero parts use their own height and never inherit tall data cards",()=>{
 const route=file("src/routes/_app/semua-site.tsx");
 assert.match(css,/\.site-comparison-grid\s*\{[^}]*grid-auto-rows:auto;align-items:start/);
 assert.match(css,/\.site-comparison-grid > article \{width:100%;height:auto;max-width:100%/);
 assert.doesNotMatch(css,/\.site-comparison-grid > article > dl \{margin-top:auto/);
 assert.match(route,/data-empty=\{row.partAktif===0\?"true":"false"\}/);
 assert.match(route,/row\.aman \+ row\.prepare \+ row\.urgent \+ row\.cekHm \+ row\.overdue > 0 \?/);
 assert.doesNotMatch(route,/min-h-7 items-start justify-center/);
 assert.match(css,/@container site-card \(max-width:25rem\)/);
});
test("record and settings grids use stable widths and natural per-row heights",()=>{
 assert.match(css,/\.compact-record-grid\s*\{[^}]*repeat\(auto-fill[^}]*grid-auto-rows: auto/);
 assert.match(css,/\.compact-record-grid > \* \{[^}]*max-width: 100%/);
 assert.match(css,/\.settings-collection\s*\{[^}]*grid-auto-rows:auto/);
 assert.match(css,/\[data-layout="collection"\]\s*\{grid-auto-rows:auto/);
});
test("Planning PS heading, full-width facts and footer are compact across different content widths",()=>{
 const route=file("src/routes/_app/planning-service.tsx");
 assert.match(route,/data-slot="ps-heading" className="flex min-w-0 flex-wrap items-center justify-between/);
 assert.match(route,/data-slot="ps-facts" className="grid w-full min-w-0 grid-cols-2 gap-x-2 gap-y-1"/);
 assert.match(route,/data-slot="ps-rate" className="col-span-2 flex min-w-0 flex-wrap items-baseline/);
 assert.match(css,/\.ps-baseline-grid > article \{display:flex;flex-direction:column;align-items:stretch/);
 assert.match(css,/\[data-slot="ps-identity"\],\[data-slot="ps-facts"\],\[data-slot="ps-actions"\] \{width:100%;min-width:0;align-self:stretch/);
 assert.match(css,/\[data-slot="ps-actions"\],\s*\[data-slot="record-actions"\][\s\S]*?grid-auto-columns:minmax\(0,1fr\)/);
 assert.match(css,/@container ps-schedule \(min-width:42rem\) and \(max-width:67\.999rem\)/);
 assert.match(css,/@container ps-schedule \(min-width:68rem\)/);
 assert.match(css,/\[data-slot="ps-actions"\] > \* \{white-space:nowrap/);
 for(const button of ["Riwayat","Konfirmasi acuan","Atur jadwal","Catat PS","Verifikasi"])assert.ok(route.includes(button),button);
});
