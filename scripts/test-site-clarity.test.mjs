import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=(path)=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("kebutuhan part tetap memisahkan estimasi periode, lewat semua tanggal, dan tanpa jadwal",()=>{
  const route=read("src/routes/_app/kebutuhan-part.tsx");
  assert.match(route,/future = rangeOK \? scoped\.filter\(p=>valid\(p\)&&p\.tglPlan!>=today&&p\.tglPlan!>=begin&&p\.tglPlan!<=end\)/);
  assert.match(route,/overdue = scoped\.filter\(p=>valid\(p\)&&p\.tglPlan!<today\)/);
  assert.match(route,/unknown = scoped\.filter\(p=>!valid\(p\)\)/);
  assert.match(route,/total = future\.length \+ overdue\.length/);
  assert.match(route,/detail==="__future" \? future : detail==="__total" \? \[\.\.\.future,\.\.\.overdue\]/);
  for (const key of ["__future","__total","__overdue","__unknown"]) assert.ok(route.includes('openDetail("'+key+'")'));
  assert.match(route,/partPlanRateText\(p\)/);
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
