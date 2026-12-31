import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {popupFactWide} from "../src/lib/popup-facts.ts";

const file=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("popup fact layout distinguishes narrative fields from short metric fields",()=>{
  for(const label of ["Mekanik","Mekanik | Aktual","Jenis pekerjaan","Catatan","Data yang kurang","Nama","Email","Akar masalah","Tindakan perbaikan","Hasil verifikasi","Catatan unit"]) assert.equal(popupFactWide(label),true,label);
  assert.equal(popupFactWide("Jenis pekerjaan","PS 3 (1000 HM)"),false);
  assert.equal(popupFactWide("Jenis pekerjaan","Penggantian komponen setelah pemeriksaan kerusakan"),true);
  for(const label of ["Tanggal ganti","HM ganti","Section","Target umur","Umur | Aktual","Catatan HM","Sisa HM | Aktual","Total","Umur","NRP"]) assert.equal(popupFactWide(label),false,label);
});
test("popup record width follows the dialog, and full-width facts cannot stretch unrelated rows",()=>{
  const css=file("src/styles.css");
  assert.match(css,/\.popup-record-list\s*\{[^}]*grid-template-columns:minmax\(0,1fr\);grid-auto-rows:auto;align-items:start/);
  assert.match(css,/\.summary-facts-grid\s*\{\s*display:flex;flex-wrap:wrap/);
  assert.match(css,/\.summary-facts-grid > \* \{\s*flex:1 1 min\(100%,8rem\)/);
  assert.match(css,/\.summary-facts-grid > :is\(\[data-popup-wide="true"\][^}]*flex-basis:100%/);
  assert.match(css,/dl\.grid \{\s*min-width:0;grid-auto-rows:auto/);
  for(const path of ["src/components/chart-detail-popup.tsx","src/components/part-card.tsx","src/routes/_app/input.tsx","src/routes/_app/karyawan.tsx","src/routes/_app/master.tsx","src/routes/_app/pengaturan.tsx","src/routes/_app/unit.$cn.tsx","src/components/repeat-breakdown-panel.tsx","src/components/post-service-panel.tsx"]) {
    const source=file(path); assert.match(source,/data-popup-wide=\{popupFactWide\(/,path);
  }
});
test("historical part age details omit the inapplicable current-age tile",()=>{
  const src=file("src/lib/chart-detail.ts");
  assert.match(src,/\.\.\.\(p\.aktif\?\[\{label:"Umur \| Aktual",value:hmText\(p\.aktual\)\}\]:\[\{label:"Tanggal ganti berikutnya"/);
});

test("employee form footer sticks within the whole form rather than a short wrapper",()=>{
 const src=file("src/routes/_app/karyawan.tsx");
 const form=src.slice(src.indexOf('onSubmit={e=>void submitEmployee(e)}'),src.indexOf('</form>:null}',src.indexOf('onSubmit={e=>void submitEmployee(e)}')));
 assert.doesNotMatch(form,/<div[^>]*>\s*<DialogFooter>/);
 assert.match(form,/<\/DialogFooter>\s*$/);
});
