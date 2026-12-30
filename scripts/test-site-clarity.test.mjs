import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=(path)=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("kebutuhan part memisahkan HM aktual tercapai, estimasi periode, cek HM dan tanpa jadwal",()=>{
  const route=read("src/routes/_app/kebutuhan-part.tsx");
  assert.match(route,/partitionPartNeed\(scoped,today,begin,end,rangeOK\)/);
  assert.match(route,/total = future\.length \+ overdue\.length/);
  for (const key of ["__future","__total","__overdue","__unknown","__waiting"]) assert.ok(route.includes('openDetail("'+key+'")'));
  assert.match(route,/partPlanRateText\(p\)/);
  assert.match(route,/grouped:false/);
});

test("PICA langsung dari kartu repeat breakdown menggunakan anchor riwayat yang sama dengan API",()=>{
  const src=read("src/components/repeat-breakdown-panel.tsx");
  assert.match(src,/aria-pressed=\{openOnly\}/);
  assert.match(src,/onClick=\{\(\)=>setSelected\(\{cn,anchor\}\)\}/);
  assert.match(src,/repeatHistory\(events\.filter\(e=>e\.cn===selected\.cn\),today\)\.find\(r=>r\.anchor===selected\.anchor\)/);
  assert.match(src,/target\?"Buka PICA":"Buat PICA"/);
  assert.match(src,/await syncAfterMutation\(router,state===/);
  assert.match(read("src/lib/mutation-refresh.ts"),/router\.invalidate\(\{sync:true\}\)/);
});

test("chat menggunakan ruang site saat dibuka dan direset, Umum tetap eksplisit",()=>{
  const src=read("src/routes/_app/chat.tsx");
  assert.match(src,/useState<Selection>\(\{ kind: "site" \}\)/);
  assert.equal((src.match(/setSelection\(\{ kind: "general" \}\)/g)??[]).length,0);
  assert.match(src,/onClick=\{\(\) => selectRoom\(\{ kind: "general" \}\)\}/);
  assert.match(src,/Umum \| Semua site/);
  assert.match(src,/overview\.site\.kode !== siteCode/);
  assert.match(src,/SiteChatPage key=\{active\?\.kode/);
  assert.match(src,/if\(activeRoomRef\.current!==roomId\)return/);
});

test("ubah keanggotaan site tidak otomatis mengubah identitas global atau melepas riwayat",()=>{
  const route=read("src/routes/_app/karyawan.tsx"), api=read("src/lib/api.ts"), store=read("src/lib/employee-membership.ts");
  assert.match(route,/Keanggotaan \| Site ini/);
  assert.match(route,/Status kerja \| Global/);
  assert.match(route,/draft\.siteActive!==draftOriginal\.siteActive\?\{siteActive:draft\.siteActive\}/);
  assert.match(api,/if\(data\.id == null && \(data\.siteActive !== undefined \|\| !data\.updateGlobal\)\)/);
  assert.match(api,/if\(data\.updateGlobal\)\{/);
  assert.match(store,/where employee_id=\$\{employeeId\} and site_id=\$\{siteId\}/);
  assert.doesNotMatch(store,/delete from|update employees/);
});

test("unit tidak ditemukan hanya mencari pada site yang dapat dibaca",()=>{
  const api=read("src/lib/unit-location-api.ts"), route=read("src/routes/_app/unit.$cn.tsx");
  assert.match(api,/await requireSite\(context.userId,data.site,"read"\)/);
  assert.match(api,/await sitesFor\(a.viewer\)/);
  assert.match(api,/where site_id=\$\{site.id\} and cn_unit=\$\{data.cn\}/);
  assert.match(api,/private, no-store/);
  assert.match(route,/locations.siteCode!==data.site/);
  assert.match(route,/isAdmin&&!otherSites.length/);
});
test("mode tabel mobile benar-benar menampilkan kolom tabel; ringkas tetap tersedia",()=>{
  const route=read("src/routes/_app/monitoring.tsx");
  assert.match(route,/mobileTable=\{view==="tabel"\}/);
  assert.match(route,/Geser tabel untuk kolom lainnya/);
  assert.match(route,/aria-label="Tabel monitoring part"/);
  // A CSS hidden class alone loses to mobile-record-list display:grid.
  assert.match(route,/\{!mobileTable\?<div className="mobile-record-list/);
  assert.match(route,/action=\{\{label:"Atur ulang",onClick:resetFilters\}\}/);
  assert.match(route,/summaryScope = scoped.filter\(e=>!quality/);
});
