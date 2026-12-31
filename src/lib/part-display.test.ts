import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildReport } from "@/lib/engine";
import { partDetailRows } from "@/lib/chart-detail";
import { rankGroups } from "@/lib/insights";
import { missingPartData, partDataAction, partPlanRateText, compactPlanRate, absolutePartTarget, partTargetDateLabel } from "@/lib/part-data-label";
import { partitionPartNeed } from "@/lib/part-need";
import { hmRows } from "@/lib/hm-summary";
import { operationalNotices } from "@/lib/ui-notifications";
import { STATUS_LABEL, STATUS_SHORT_LABEL, STATUS_EXPLANATION } from "@/lib/status-label";
import { applyWorstCase, avgCheck, cardNumbers, displaySisaEstimasiHm, displaySisaHm, hmFigure, signedDays, signedHm, STATUS_USES_WORST_CASE } from "@/lib/part-display";

const v6 = JSON.parse(readFileSync(new URL("./fixtures/excel-v6.json", import.meta.url), "utf8"));
const today = "2026-11-17";
const report = buildReport({ today, units: v6.units, components: v6.components, categories: v6.categories, events: v6.events });
const part = (cn: string, komponen: string) => report.parts.find((p) => p.cn === cn && p.komponen === komponen && p.aktif)!;

describe("Daftar card numbers", () => {
  it("DT030-0159 AIR FILTER: actual is primary, estimate separate", () => {
    const p = part("DT030-0159", "AIR FILTER");
    assert.equal(p.aktual, 0); // engine keeps Excel's value
    const n = cardNumbers(p, today);
    assert.equal(n.estimated, true);
    assert.equal(n.used, p.aktual);
    assert.equal(n.percent, 0);
    assert.equal(displaySisaHm(p, today), hmFigure(p, today)?.actualSisaHm);
    assert.equal(displaySisaHm(p, today), n.sisaHm);
    assert.ok((displaySisaEstimasiHm(p, today) ?? 0) < 0);
    assert.equal(n.sisaHari, -10);
    assert.equal(signedDays(n.sisaHari), "−10 hari");
  });
  it("contoh Enggi: ganti 6.998, HM terakhir 7.504, aktual 506 vs estimasi 1.286", () => {
    const base = part("DT030-0159", "AIR FILTER");
    const p = { ...base, aktual: 506, spoHm: 1000, avg: 15, tglDasar: "2026-10-31", tglHm: "2026-10-31", hmTerakhir: 7504, hmGanti: 6998, tglGanti: "2026-09-26" };
    const f = hmFigure(p, "2026-12-22")!;
    assert.equal(f.actualUsed, 506);
    assert.equal(f.actualPercent, 51);
    assert.equal(f.actualSisaHm, 494);
    assert.equal(f.estimatedUsed, 1286);
    assert.equal(f.estimatedPercent, 129);
    assert.equal(f.estimatedSisaHm, -286);
    assert.equal(displaySisaHm(p, "2026-12-22"), 494);
    assert.equal(displaySisaEstimasiHm(p, "2026-12-22"), -286);
  });
  it("measured HM keeps the actual wear", () => {
    const p = report.parts.find((x) => x.aktif && x.hmTerakhir != null && x.hmGanti != null && x.hmTerakhir > x.hmGanti && x.spoHm)!;
    const n = cardNumbers(p, today);
    assert.equal(n.estimated, false);
    assert.equal(n.used, p.aktual);
  });
  it("formats signs", () => {
    assert.equal(signedDays(14), "14 hari");
    assert.equal(signedDays(null), "-");
    assert.equal(signedHm(-140), "−140");
    assert.equal(signedHm(1000), "1.000");
  });
});

describe("Primary HM figure (display only)", () => {
  it("worst-case status flag is OFF and leaves the Excel v6 report untouched", () => {
    assert.equal(STATUS_USES_WORST_CASE, false);
    const same = applyWorstCase(report, new Map(), today);
    assert.equal(same, report);
    assert.deepEqual([report.kpis.aman, report.kpis.prepare, report.kpis.urgent, report.kpis.cekHm, report.kpis.overdue], [208, 45, 40, 25, 0]);
  });
  it("stale reading (> 7 days) shows the estimate; recent reading shows the actual", () => {
    const stale = { ...part("DT030-0159", "AIR FILTER") };
    const f = hmFigure(stale, today)!;
    assert.equal(f.kind, "estimasi");
    assert.equal(f.used, Math.round(stale.aktual! + stale.avg! * f.days));
    const fresh = hmFigure({ ...stale, tglDasar: "2026-11-12" }, today)!;
    assert.equal(fresh.kind, "aktual");
    assert.equal(fresh.used, stale.aktual);
  });
  it("avg check flags a stretch that is off by more than 25%", () => {
    const ev = [
      { cn: "X", tanggal: "2026-01-01", hm: 1000 },
      { cn: "X", tanggal: "2026-01-11", hm: 1100 },
    ];
    assert.equal(avgCheck(ev, "X", 10)?.suspect, false);
    assert.equal(avgCheck(ev, "X", 12)?.suspect, false); // 17% off: within 25%
    assert.equal(avgCheck(ev, "X", 14)?.suspect, true); // 29% off
    assert.equal(avgCheck(ev.slice(0, 1), "X", 10), null);
  });
});

describe("Rincian dan peringkat status", () => {
  it("riwayat tidak menyematkan status part saat ini pada catatan penggantian", () => {
    const p = part("DT030-0159", "AIR FILTER");
    const history = partDetailRows([p], "history")[0];
    assert.equal(history.status, undefined);
    assert.match(history.note ?? "", /^Tanggal ganti:/);
    assert.equal(partDetailRows([p], "install")[0].status, p.status);
  });
  it("jumlah status ditambah yang belum dihitung sama dengan total terpasang", () => {
    const ranked = rankGroups(report.parts, p => p.section || p.site);
    assert.ok(ranked.length > 0);
    for (const row of ranked) {
      assert.equal(Object.values(row.counts).reduce((a,b)=>a+b,0)+row.unclassified, row.total);
      assert.equal(row.attention,row.counts["PREPARE PART"]+row.counts["URGENT PREPARE"]+row.counts["CEK HM"]+row.counts.OVERDUE);
    }
  });
  it("contoh aktual 61%, estimasi 113%, tidak mengubah aktual atau status", () => {
    const p = {...part("DT030-0159", "AIR FILTER"), aktual:1219, spoHm:2000, avg:15, tglDasar:"2026-10-16", tglHm:"2026-10-16"};
    const f = hmFigure(p,"2026-12-24")!;
    assert.equal(f.actualUsed,1219);
    assert.equal(f.actualPercent,61);
    assert.equal(f.actualSisaHm,781);
    assert.equal(f.estimatedUsed,2254);
    assert.equal(f.estimatedPercent,113);
    assert.equal(f.estimatedSisaHm,-254);
  });
});

describe("Keterangan data mengikuti prasyarat asli", () => {
  const unit={cn:"QA-A",model:"Uji",eqType:"QA",kategori:"QA",site:"QA",section:"QA",status:"Aktif",avgOverride:null};
  const event={id:1,jenis:"GANTI KOMPONEN" as const,cn:unit.cn,tanggal:"2026-12-01",hm:100,komponen:"QA PART",problem:null};
  const component={id:1,nama:"QA PART",spoHm:100,brand:"",status:"Aktif"};
  const category={id:1,nama:"QA",avgHmHari:10,sort:1};
  function scenario(opts:{hm:number|null;spo:number;avg:number;actual?:number}) {
    const events=[{...event,hm:opts.hm},...(opts.actual==null?[]:[{...event,id:2,jenis:"UPDATE HM" as const,tanggal:"2026-12-20",hm:opts.actual,komponen:null}])];
    return buildReport({today:"2026-12-24",units:[unit],components:[{...component,spoHm:opts.spo}],categories:[{...category,avgHmHari:opts.avg}],events}).parts[0];
  }
  it("alasan berbeda untuk HM kosong, target 0, dan HM/hari 0", () => {
    const absentHm=scenario({hm:null,spo:100,avg:10});
    const absentTarget=scenario({hm:100,spo:0,avg:10});
    const absentAvg=scenario({hm:100,spo:100,avg:0});
    for(const p of [absentHm,absentTarget,absentAvg]) assert.equal(p.status,null);
    assert.deepEqual(missingPartData(absentHm),["HM saat ganti belum diisi"]);
    assert.deepEqual(missingPartData(absentTarget),["Target umur part belum diisi"]);
    assert.deepEqual(missingPartData(absentAvg),["Rata-rata HM/hari harus lebih dari 0"]);
    assert.equal(missingPartData(scenario({hm:null,spo:0,avg:0})).length,3);
    assert.match(partDataAction(absentTarget),/Master Part/);
    assert.match(partDetailRows([absentAvg],"plan")[0].missingData??"",/HM\/hari/);
    assert.equal(partDetailRows([absentAvg],"history")[0].missingData,undefined);
  });
  it("target tercapai walaupun tidak ada HM/hari untuk jadwal", () => {
    const p=scenario({hm:100,spo:100,avg:0,actual:200});
    assert.equal(p.status,"OVERDUE");
    assert.equal(p.tglPlan,"2026-12-20");
    assert.equal(p.targetDateBasis,"observed");
    assert.equal(partDetailRows([p],"plan")[0].fixData,undefined);
  });
  it("HM/hari di atas 24 diberi peringatan, bukan rata-rata siap pakai",()=>{
    const upd={...event,jenis:"UPDATE HM" as const,komponen:null,hm:100};
    const next={...upd,id:2,tanggal:"2026-12-20",hm:1500};
    const row=hmRows([unit],[upd,next],[category])[0];
    assert.equal(row.avgLog,null);
    assert.equal(row.qualifies,false);
    assert.equal(row.hmTerakhir,1500);
    assert.match(row.reason??"",/Kenaikan HM tidak wajar/);
    assert.equal(row.avgUsed,category.avgHmHari);
  });
  it("status HM catatan berbeda dari status aktif unit", () => {
    const upd={...event,jenis:"UPDATE HM" as const,komponen:null};
    assert.match(hmRows([unit],[event],[category])[0].reason??"",/Belum ada catatan Update HM/);
    assert.match(hmRows([unit],[upd],[category])[0].reason??"",/Baru 1/);
    assert.match(hmRows([unit],[upd,{...upd,id:2,tanggal:"2026-12-04"}],[category])[0].reason??"",/HM tidak naik/);
    assert.match(hmRows([unit],[upd,{...upd,id:2,tanggal:"2026-12-04",hm:150}],[category])[0].reason??"",/kurang dari 7 hari/);
  });
  it("notifikasi target HM tidak mengklaim tanggal jadwal lewat; data kurang sesuai status", () => {
    const reached=scenario({hm:100,spo:100,avg:0,actual:200});
    const missing=scenario({hm:null,spo:100,avg:10});
    const notices=operationalNotices({parts:[reached,missing],events:[],units:[unit],components:[],categories:[],problems:[],today:"2026-12-24",thresholds:{prepareMonths:2,urgentMonths:0}});
    assert.equal(notices.find(n=>n.id==="overdue")?.title,"Ganti part");
    assert.equal(notices.find(n=>n.id==="missing-data")?.count,1);
    assert.equal(notices.find(n=>n.id==="missing-data")?.search?.status,"data");
  });
});


describe("Operational status wording", () => {
  it("states actions instead of implying a physical inspection or success", () => {
    assert.equal(STATUS_LABEL.AMAN,"Pantau HM");
    assert.equal(STATUS_LABEL.OVERDUE,"Ganti part");
    assert.match(STATUS_EXPLANATION.AMAN,/bukan jaminan kondisi fisik/);
    assert.match(STATUS_EXPLANATION.OVERDUE,/mencapai atau melewati batas HM/);
    assert.match(STATUS_EXPLANATION["CEK HM"],/lebih dari 7 hari/);
    assert.deepEqual(STATUS_LABEL, {AMAN:"Pantau HM", "PREPARE PART":"Siapkan part", "URGENT PREPARE":"Segera siapkan", "CEK HM":"Cek HM", OVERDUE:"Ganti part"});
    assert.deepEqual(STATUS_SHORT_LABEL, STATUS_LABEL);
    assert.ok(Object.values(STATUS_LABEL).every(label=>label.length<=14));
  });
});

describe("Rincian grafik memakai tanggal dan HM sumber, bukan tanggal lain",()=>{
  it("semua mode menampilkan tanggal ganti dan HM ganti yang sama, plan tetap terpisah",()=>{
    const p={...part("DT030-0159","AIR FILTER"),tglGanti:"2026-09-26",hmGanti:6998,tglHm:"2026-10-31",hmTerakhir:7504,tglPlan:"2027-01-01",spoHm:1000,aktual:506};
    for(const mode of ["plan","install","history","lifetime"] as const){
      const facts=Object.fromEntries(partDetailRows([p],mode)[0].facts!.map(f=>[f.label,f.value]));
      assert.equal(facts["Tanggal ganti"],"26 Sep 2026");
      assert.equal(facts["HM ganti"],"6.998 HM");
    }
    const facts=Object.fromEntries(partDetailRows([p],"plan")[0].facts!.map(f=>[f.label,f.value]));
    assert.equal(facts["Tanggal HM"],"31 Okt 2026");
    assert.equal(facts["HM terakhir"],"7.504 HM");
    assert.equal(facts["Perkiraan ganti"],"1 Jan 2027");
    assert.equal(facts["Sisa HM | Aktual"],"494 HM");
    const absent=Object.fromEntries(partDetailRows([{...p,hmGanti:null,tglPlan:null}],"plan")[0].facts!.map(f=>[f.label,f.value]));
    assert.equal(absent["HM ganti"],"Belum diisi");
    assert.equal(absent["Perkiraan ganti"],"Belum tersedia");
  });
});

describe("Acuan HM/hari untuk estimasi kebutuhan part",()=>{
  it("menjelaskan acuan yang benar-benar dipakai tanpa mengubah angka",()=>{
    const p=part("DT030-0159","AIR FILTER");
    const manual={...p,avg:7.5,avgSumber:"unit" as const};
    const category={...p,avg:12,avgSumber:"kategori" as const,kategori:"DUMP TRUCK"};
    const legacy={...category,avg:0,tglPlan:null};
    assert.equal(partPlanRateText(manual),"7,5 HM/hari · Khusus unit");
    assert.equal(partPlanRateText(category),"12 HM/hari · Kategori DUMP TRUCK");
    assert.equal(compactPlanRate(category),"12 HM/hari");
    assert.equal(compactPlanRate(legacy),"Belum diisi");
    assert.match(partPlanRateText(legacy),/0 HM\/hari.*Acuan belum valid/);
    assert.equal(partPlanRateText({...p,avg:null,avgSumber:"kosong"}),"Belum ada acuan yang valid");
    assert.match(partDataAction(legacy),/Master Kategori DUMP TRUCK/);
    const row=partDetailRows([legacy],"plan")[0];
    assert.match(row.missingData??"",/HM\/hari/);
    assert.match(row.fixData??"",/Master Kategori DUMP TRUCK/);
    assert.equal(row.facts?.find(f=>f.label==="HM/hari | Acuan")?.value,partPlanRateText(legacy));
  });
});

describe("Confirmed part need vs forecast",()=>{
  it("separates all cohorts and preserves known due part without a date",()=>{
    const base=part("DT030-0159","AIR FILTER");
    const rows=[
      {...base,id:1,status:"OVERDUE" as const,tglPlan:null},
      {...base,id:2,status:"CEK HM" as const,tglPlan:"2027-01-02"},
      {...base,id:3,status:"URGENT PREPARE" as const,tglPlan:"2026-12-28"},
      {...base,id:4,status:"PREPARE PART" as const,tglPlan:"2027-01-05"},
      {...base,id:5,status:null,tglPlan:null},
      {...base,id:6,status:"AMAN" as const,tglPlan:"2027-02-02"},
    ];
    const result=partitionPartNeed(rows,"2026-12-28","2027-01-01","2027-01-31",true);
    assert.deepEqual(result.confirmed.map(p=>p.id),[1]);
    assert.deepEqual(result.waiting.map(p=>p.id),[2,3]);
    assert.deepEqual(result.future.map(p=>p.id),[4]);
    assert.deepEqual(result.unknown.map(p=>p.id),[5]);
    assert.deepEqual(result.outside.map(p=>p.id),[6]);
    assert.equal(Object.values(result).flat().length,rows.length);
    assert.equal(partitionPartNeed(rows,"2026-12-28","","",false).confirmed.length,1);
  });
  it("reports absolute HM separately and never guesses a missing value",()=>{
    assert.equal(absolutePartTarget({hmGanti:10000,spoHm:1000}),11000);
    assert.equal(absolutePartTarget({hmGanti:null,spoHm:1000}),null);
    assert.equal(absolutePartTarget({hmGanti:10000,spoHm:0}),null);
    assert.equal(partTargetDateLabel({status:"OVERDUE",targetDateBasis:"observed"}),"Target tercatat");
    assert.equal(partTargetDateLabel({status:"OVERDUE",targetDateBasis:"interpolated"}),"Estimasi target tercapai");
  });
});
