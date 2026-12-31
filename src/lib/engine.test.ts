import { scopedMechanicEvents } from "@/lib/mechanic-scope";
import { rankGroups, matchesPeriod, monthDayCounts } from "@/lib/insights";
import { sectionUnitSummary } from "@/lib/section-unit-summary";
/**
 * Parity with the Excel workbook MONITORING_AC_v6.xlsx (fixture = its data plus
 * the values Excel itself calculated, frozen at 2026-11-16).
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildReport, hmLogSummary, isRealIsoDate, kategoriFromEqType, latestHmByUnit, type EventRec } from "@/lib/engine";
import { aktifPerKategori, avgLifetimeRiwayat, eventChecks, lifetimeVsSpo, topProblems, topUnits, rankAllPartRows } from "@/lib/analytics";

const v6 = JSON.parse(readFileSync(new URL("./fixtures/excel-v6.json", import.meta.url), "utf8"));
const today: string = v6.expected.today;
const report = buildReport({ today, units: v6.units, components: v6.components, categories: v6.categories, events: v6.events });
const pairs = (rows: { name: string; n: number }[]) => rows.map((r) => [r.name, r.n]);

describe("engine parity with Excel v6 MONITORING", () => {
  it("has the same 324 rows in the same order", () => {
    assert.equal(report.parts.length, 324);
    assert.equal(v6.mon.length, 324);
    report.parts.forEach((p, i) => {
      assert.equal(p.cn, v6.mon[i].cn, `row ${i}`);
      assert.equal(p.komponen, v6.mon[i].komp, `row ${i}`);
    });
  });

  it("preserves Excel parity on every reliable active row, with suspect/closed trajectories excluded", () => {
    let same = 0;
    report.parts.forEach((p, i) => {
      const m = v6.mon[i];
      const at = `${p.cn} ${p.komponen} (row ${i})`;
      assert.equal(p.aktif,m.aktif,at);
      assert.equal(p.avg,m.avg,at);
      if(!p.aktif || p.hmQualityIssue){
        assert.equal(p.aktual,null,at);
        assert.equal(p.estimasi,null,at);
        assert.equal(p.sisaHm,null,at);
        assert.equal(p.tglPlan,null,at);
        assert.equal(p.status,p.aktif?"CEK HM":null,at);
        return;
      }
      // Status split 2026-12-22: Excel OVERDUE from plan date alone becomes
      // CEK HM/URGENT when actual wear is still below SPO.
      if (m.status === "OVERDUE" && p.aktual != null && p.spoHm != null && p.aktual < p.spoHm) {
        assert.ok(p.status === "CEK HM" || p.status === "URGENT PREPARE", at);
      } else {
        assert.equal(p.status, m.status, at);
      }
      // Reached targets now use observed crossing, not last reading date.
      if(p.status==="OVERDUE") {
        assert.ok(p.tglPlan==null||p.tglPlan<=p.tglHm,at);
      } else assert.equal(p.tglPlan ?? "", (m.plan ?? "").slice(0, 10), at);
      assert.equal(p.aktual, m.aktual, at);
      assert.equal(p.sisaHm, m.sisa, at);
      assert.equal(p.avg, m.avg, at);
      assert.equal(p.aktif, m.aktif, at);
      assert.equal(p.estimasi ?? "", m.est == null || m.est === "" ? "" : Math.round(Number(m.est)), at);
      same += 1;
    });
    assert.equal(same, 299);
    assert.equal(report.parts.filter(p=>p.aktif&&p.hmQualityIssue).length,20);
    assert.equal(report.parts.filter(p=>!p.aktif).length,5);
  });

  it("matches HM terakhir except where Excel reads a blank HM as 0", () => {
    const diffs = report.parts.filter((p, i) => String(p.hmTerakhir ?? "") !== String(v6.mon[i].hmT ?? "")).map((p) => p.cn);
    // DT090-0617: the newest INPUT row has no HM; Excel shows 0, the web ignores
    // the blank reading (documented difference).
    assert.deepEqual([...new Set(diffs)], ["DT090-0617"]);
  });

  it("preserves Excel counts and explicitly changes only derived KPIs for unsafe HM", () => {
    const k = report.kpis, e = v6.expected.kpis;
    for (const key of ["totalGanti","partAktif","unitTerdaftar","unitDipantau"] as const) assert.equal(k[key], e[key], key);
    // Same frozen workbook, not modified source data: 20 installed parts now
    // require HM review. Counts below are the intentional audit correction.
    assert.deepEqual([k.aman,k.prepare,k.urgent,k.cekHm,k.overdue,k.bulanDepan],[210,46,37,25,0,42]);
    assert.equal(k.aman+k.prepare+k.urgent+k.cekHm+k.overdue+report.parts.filter(p=>p.aktif&&!p.status).length,k.partAktif);
  });
});

describe("dashboard analytics parity", () => {
  it("top 10 units", () => assert.deepEqual(pairs(topUnits(report.parts)), v6.expected.topUnits));
  it("top 10 problems", () => assert.deepEqual(pairs(topProblems(report.parts, v6.problems)), v6.expected.topProblems));
  it("installed parts per category", () =>
    assert.deepEqual(pairs(aktifPerKategori(report.parts, v6.categories)), v6.expected.aktifPerKategori));
  it("lifetime vs SPO excludes unreliable intervals and current meter trajectories", () => {
    const rows=lifetimeVsSpo(report.parts,v6.components).map(r=>[r.komponen,r.spo,r.riwayat,r.aktual]);
    const changes={
      "COMPRESSOR assy":[null,161],"V-BELT":[232,40],"MAGNET CLUTCH":[null,0],
      "MOTOR BLOWER":[null,156],"EXPANTION VALVE":[null,54],
      "RECEIVER DRIER":[475,86],"AIR FILTER":[null,58],
    } as Record<string,(number|null)[]>;
    assert.deepEqual(rows,v6.expected.lifetime.map((r:[string,number,number|null,number|null])=>changes[r[0]]?[r[0],r[1],...changes[r[0]]]:r));
    const invalid=report.parts.filter(p=>p.lifetimeIssue);
    assert.equal(invalid.length,1);assert.equal(invalid[0].cn,"DT020-0192");
    assert.equal(invalid[0].komponen,"AIR FILTER");assert.equal(invalid[0].lifetimeRiwayat,null);
  });
  it("persentase grafik memakai umur rata-rata sebelum pembulatan",()=>{
    const rows=lifetimeVsSpo(report.parts,v6.components,true);
    for(const row of rows){
      const values=report.parts.filter(p=>p.komponen===row.komponen&&p.lifetimeRiwayat!=null&&p.lifetimeRiwayat>=0).map(p=>p.lifetimeRiwayat!);
      if(values.length) assert.equal(row.riwayat,values.reduce((a,b)=>a+b,0)/values.length);
    }
  });
  it("rata-rata lifetime riwayat 318 after excluding the unreliable 273 HM interval", () => assert.equal(avgLifetimeRiwayat(report.parts),318));
  it("legacy event status compatibility check flags affected part records", () => {
    const checks = eventChecks(v6.events, report.parts, v6.units, today);
    assert.equal([...checks.values()].filter((v) => v !== "OK").length, 21);
  });
  it("61 units qualify for the HM-log average rather than 74 when ignoring anomalies", () => {
    const cns = [...new Set(v6.events.map((e: EventRec) => e.cn))] as string[];
    assert.equal(cns.filter((cn) => hmLogSummary(v6.events, cn,today).qualifies).length, 61);
  });
});

describe("rules", () => {
  it("HM terakhir: same-date tie takes the highest HM", () => {
    const events: EventRec[] = [
      { id: 1, jenis: "UPDATE HM", cn: "A", tanggal: "2026-01-05", hm: 900, komponen: null, problem: null },
      { id: 2, jenis: "GANTI KOMPONEN", cn: "A", tanggal: "2026-01-05", hm: 1000, komponen: "X", problem: "P" },
      { id: 3, jenis: "UPDATE HM", cn: "A", tanggal: "2026-01-04", hm: 2000, komponen: null, problem: null },
    ];
    assert.equal(latestHmByUnit(events).get("A")?.hm, 1000);
  });

  it("HM-log average needs >= 2 readings, >= 7 days and rising HM", () => {
    const up = (id: number, tanggal: string, hm: number): EventRec => ({ id, jenis: "UPDATE HM", cn: "A", tanggal, hm, komponen: null, problem: null });
    assert.equal(hmLogSummary([up(1, "2026-01-01", 100)], "A").qualifies, false);
    assert.equal(hmLogSummary([up(1, "2026-01-01", 100), up(2, "2026-01-05", 150)], "A").qualifies, false);
    const ok = hmLogSummary([up(1, "2026-01-01", 100), up(2, "2026-01-11", 225)], "A");
    assert.equal(ok.qualifies, true);
    assert.equal(ok.avg, 12.5);
  });

  it("category from EQ_TYPE matches the Excel MASTER_UNIT column", () => {
    // Two BACKHOE LOADER units carry a typed-over value instead of the formula
    // (manual override, a category not in MASTER_KATEGORI) — skip those.
    const known = new Set(v6.categories.map((c: { nama: string }) => c.nama));
    let checked = 0;
    for (const u of v6.units) {
      if (u.kategori && !known.has(u.kategori)) continue;
      assert.equal(kategoriFromEqType(u.eqType, v6.categories), u.kategori, u.cn);
      checked += 1;
    }
    assert.ok(checked > 400);
    assert.equal(kategoriFromEqType("  dump  truck HINO ", v6.categories), "DUMP TRUCK");
    assert.equal(kategoriFromEqType("GENSET", v6.categories), "");
  });

  it("isRealIsoDate rejects impossible dates", () => {
    for (const ok of ["2026-11-16", "2024-02-29", "2000-02-29"]) assert.equal(isRealIsoDate(ok), true, ok);
    for (const bad of ["2025-02-29", "2026-02-31", "2026-13-01", "2026-00-10", "2026-04-31", "1900-02-29", "26-11-16", "2026-1-5", "", "abc"])
      assert.equal(isRealIsoDate(bad), false, bad);
  });
});


describe("per-site plan thresholds", () => {
  it("preserves the existing 2/1-month defaults", () => {
    const explicit = buildReport({ today, units: v6.units, components: v6.components, categories: v6.categories, events: v6.events, thresholds: { prepareMonths: 2, urgentMonths: 1 } });
    assert.deepEqual(explicit.parts.map((p) => p.status), report.parts.map((p) => p.status));
  });
  it("changes warning categories without changing plan dates or HM", () => {
    const short = buildReport({ today, units: v6.units, components: v6.components, categories: v6.categories, events: v6.events, thresholds: { prepareMonths: 1, urgentMonths: 0 } });
    assert.deepEqual(short.parts.map((p) => p.tglPlan), report.parts.map((p) => p.tglPlan));
    assert.deepEqual(short.parts.map((p) => p.sisaHm), report.parts.map((p) => p.sisaHm));
    for (let i = 0; i < short.parts.length; i++) {
      if (report.parts[i].status === "OVERDUE") assert.equal(short.parts[i].status, "OVERDUE");
    }
  });
});

describe("status split actual vs plan", () => {
  const base = {
    units: [{ cn: "A", model: "M", eqType: "DUMP TRUCK", kategori: "DUMP TRUCK", site: "S", section: "PDL", status: "Aktif", avgOverride: 20 }],
    components: [{ id: 1, nama: "Filter", spoHm: 600, brand: "", status: "Aktif" }],
    categories: [{ id: 1, nama: "DUMP TRUCK", avgHmHari: 20, sort: 1 }],
  };
  const ganti: EventRec = { id: 1, jenis: "GANTI KOMPONEN", cn: "A", tanggal: "2026-12-01", hm: 1000, komponen: "Filter", problem: "P" };
  const upd = (tanggal: string, hm: number): EventRec => ({ id: 2, jenis: "UPDATE HM", cn: "A", tanggal, hm, komponen: null, problem: null });

  it("idle unit, stale HM, plan past but actual below SPO = CEK HM", () => {
    const r = buildReport({ ...base, today: "2027-01-15", events: [ganti, upd("2026-12-16", 1300)] });
    assert.equal(r.parts[0].aktual, 300);
    assert.equal(r.parts[0].status, "CEK HM");
    assert.equal(r.kpis.cekHm, 1);
    assert.equal(r.kpis.overdue, 0);
  });

  it("HM updated while idle shifts plan, not overdue", () => {
    const r = buildReport({ ...base, today: "2026-12-31", events: [ganti, upd("2026-12-31", 1300)] });
    assert.equal(r.parts[0].tglPlan, "2027-01-15");
    assert.notEqual(r.parts[0].status, "OVERDUE");
    assert.notEqual(r.parts[0].status, "CEK HM");
  });

  it("legacy HM mundur tidak menjadi umur nol atau Pantau HM", () => {
    const result=buildReport({...base,today:"2026-12-31",events:[ganti,upd("2026-12-15",900)]});
    const part=result.parts[0];
    assert.equal(part.aktual,null);
    assert.equal(part.estimasi,null);
    assert.equal(part.sisaHm,null);
    assert.equal(part.tglPlan,null);
    assert.equal(part.status,"CEK HM");
    assert.match(part.cek,/lebih kecil/);
  });

  it("dates actual target crossing from adjacent readings, not last HM date", () => {
    const r=buildReport({...base,today:"2027-01-20",events:[ganti,upd("2026-12-16",1300),upd("2027-01-05",1700),upd("2027-01-15",1900)]});
    assert.equal(r.parts[0].status,"OVERDUE");
    assert.equal(r.parts[0].tglPlan,"2026-12-31");
    assert.equal(r.parts[0].targetDateBasis,"interpolated");
  });
  it("actual reaching SPO today = OVERDUE same day", () => {
    const r = buildReport({ ...base, today: "2026-12-31", events: [ganti, upd("2026-12-31", 1600)] });
    assert.equal(r.parts[0].status, "OVERDUE");
  });
});

describe("UI indicator semantics and section navigation", () => {
  it("full ranking totals count every replacement and every currently installed part", () => {
    const all=rankAllPartRows(report.parts,p=>p.cn);
    assert.equal(all.reduce((n,r)=>n+r.n,0),report.parts.length);
    assert.ok(all.length>10);
    assert.equal(rankAllPartRows(report.parts,p=>p.kategori||"Tanpa kategori",true).reduce((n,r)=>n+r.n,0),report.parts.filter(p=>p.aktif).length);
  });
  it("count groups include unknown status and sort by action count not weighted risk", () => {
    const p=report.parts[0];
    const rows=rankGroups([
      {...p,aktif:true,status:"PREPARE PART",section:"A"},
      {...p,aktif:true,status:"CEK HM",section:"A"},
      {...p,aktif:true,status:null,section:"A"},
      {...p,aktif:true,status:"OVERDUE",section:"B"},
      {...p,aktif:false,status:"OVERDUE",section:"B"},
    ],row=>row.section);
    assert.equal(rows[0].name,"A");
    assert.equal(rows[0].total,3);
    assert.equal(rows[0].attention,2);
    assert.equal(rows[0].unclassified,1);
    assert.equal(rows[1].total,1);
  });
  it("section totals reconcile with master, all records and active parts; includes unrecorded units", () => {
    const groups=sectionUnitSummary(v6.units,v6.events,report.parts,u=>u.section||u.site||"Tanpa lokasi");
    assert.equal(groups.reduce((n,g)=>n+g.total,0),v6.units.length);
    assert.ok(groups.some(g=>g.unrecorded>0));
    for(const g of groups) {
      assert.equal(g.recorded+g.unrecorded,g.total);
      assert.equal(g.units.length,g.total);
      for(const row of g.units) {
        const events=v6.events.filter((e:EventRec)=>e.cn===row.unit.cn);
        assert.equal(row.records,events.length);
        assert.equal(row.replacements,events.filter((e:EventRec)=>e.jenis==="GANTI KOMPONEN").length);
        assert.equal(row.installed,report.parts.filter(p=>p.aktif&&p.cn===row.unit.cn).length);
      }
    }
  });
});


describe("Verified mechanic activity scope",()=>{
  it("same name, different identity and Section stay separate",()=>{
    const base:EventRec={id:1,jenis:"GANTI KOMPONEN",cn:"A",tanggal:"2026-12-01",hm:100,komponen:"Filter",problem:"P",mechanicName:"Nama Sama"};
    const rows=[base,{...base,id:2,cn:"B"},{...base,id:3,cn:"C"},{...base,id:4,cn:"A",jenis:"UPDATE HM" as const,komponen:null,problem:null}];
    const eventMap=new Map(rows.map(row=>[row.id,row]));
    const sectionMap=new Map([["A","HAJU"],["B","PDL"],["C","HAJU"]]);
    assert.deepEqual(scopedMechanicEvents([1,2,1,4],eventMap,sectionMap,["HAJU"]).map(e=>e.id),[1]);
    assert.deepEqual(scopedMechanicEvents([1,2],eventMap,sectionMap,["PDL"]).map(e=>e.id),[2]);
    assert.deepEqual(scopedMechanicEvents([3],eventMap,sectionMap,["HAJU"]).map(e=>e.id),[3]);
  });
});

describe("chart period scopes", () => {
  it("filters calendar months and years without mutating historical lifetime intervals", () => {
    const sample = report.parts.find(p=>p.lifetimeRiwayat!=null)!;
    const period=sample.tglGanti.slice(0,7);
    const scoped=report.parts.filter(p=>matchesPeriod(p.tglGanti,period));
    assert.ok(scoped.length<=report.parts.length);
    assert.equal(scoped.find(p=>p.id===sample.id)?.lifetimeRiwayat,sample.lifetimeRiwayat);
    const ranked=rankAllPartRows(scoped,p=>p.cn);
    assert.equal(ranked.reduce((n,r)=>n+r.n,0),scoped.length);
    assert.equal(scoped.every(p=>p.tglGanti.startsWith(period)),true);
    assert.equal(matchesPeriod("2025-01-01","2026"),false);
    assert.equal(matchesPeriod("2026-01-31","2026-01"),true);
    assert.equal(matchesPeriod(null,"2026-01"),false);
    assert.equal(matchesPeriod("2025-02-01",""),true);
  });
  it("builds daily HM bars with leap days and excludes other months and years",()=>{
    const days=monthDayCounts(["2024-02-01","2024-02-01","2024-02-29","2024-03-01","2025-02-01"],2024,2);
    assert.equal(days.length,29);
    assert.equal(days[0].count,2);
    assert.equal(days[28].count,1);
    assert.equal(days[28].month,"2024-02-29");
    assert.equal(days.reduce((n,r)=>n+r.count,0),3);
    assert.equal(monthDayCounts([],2026,2).length,28);
  });
});

describe("site-specific unit category resolution",()=>{
  it("normalizes exact Master labels and resolves unique known aliases",async()=>{
    const {resolveUnitCategory,chooseUnitCategory}=await import("./category-integrity.ts");
    const master=["WASHING TRUCK","MAN LIFT","LOWBOY TRUCK","TOWER LAMP","WASTE OIL TRUCK"].map(nama=>({nama}));
    for(const [i,input] of ["wash truck","MANLIFT","LOWBOY","TOWER LIGHT","WASTE TRUCK"].entries()){
      assert.equal(resolveUnitCategory(input,master).name,master[i].nama);
    }
    assert.equal(resolveUnitCategory(" washING  truck ",master).name,"WASHING TRUCK");
    assert.equal(resolveUnitCategory("WASH TRUCK",[...master,{nama:"WASH TRUCK"}]).name,"WASH TRUCK");
    assert.equal(resolveUnitCategory("wash truck",[{nama:"WASHING TRUCK"},{nama:"Washing Truck"}]).kind,"ambiguous");
    assert.equal(resolveUnitCategory("LOWBOY",[{nama:"DUMP TRUCK"}]).kind,"unknown");
    assert.equal(chooseUnitCategory("EXTERNAL","",master).ok,false);
    assert.deepEqual(chooseUnitCategory("","",master,"LEGACY UNKNOWN"),{ok:true,name:"LEGACY UNKNOWN"});
  });
  it("selects the longest specific equipment type, never a word substring",()=>{
    const cats=[{nama:"DUMP TRUCK",sort:1},{nama:"ARTICULATED DUMP TRUCK",sort:2},{nama:"TRUCK",sort:3},{nama:"WASHING TRUCK",sort:4}];
    assert.equal(kategoriFromEqType("ARTICULATED DUMP TRUCK VOLVO",cats),"ARTICULATED DUMP TRUCK");
    assert.equal(kategoriFromEqType("WASH TRUCK HINO",cats),"WASHING TRUCK");
    assert.equal(kategoriFromEqType("DUMP TRUCKS",cats),"");
    assert.equal(kategoriFromEqType("ARTICULATED DUMP TRUCK",cats),"ARTICULATED DUMP TRUCK");
  });
});

describe("shared HM quality for current parts, HM/hari and historical records",()=>{
  const unit={cn:"QA-HM",model:"M",eqType:"DT",kategori:"DT",site:"QA",section:"HAJU",status:"Aktif",avgOverride:20};
  const components=[{id:1,nama:"FILTER",spoHm:500,brand:"",status:"Aktif"}];
  const categories=[{id:1,nama:"DT",avgHmHari:15,sort:1}];
  const ev=(id:number,tanggal:string,hm:number,part=false):EventRec=>({id,cn:unit.cn,jenis:part?"GANTI KOMPONEN":"UPDATE HM",komponen:part?"FILTER":null,problem:part?"PS 250":null,tanggal,hm});
  const meter=(events:EventRec[])=>buildReport({today:"2026-12-31",units:[unit],components,categories,events});
  it("1,000→9,000 HM in 19 days remains raw, never OVERDUE or forecast",()=>{
    const records=[ev(1,"2026-12-01",1000,true),ev(2,"2026-12-20",9000)];
    const r=meter(records),p=r.parts[0];
    assert.equal(p.hmTerakhir,9000);assert.equal(p.hmGanti,1000);
    assert.equal(p.status,"CEK HM");assert.match(p.hmQualityIssue??"",/Kenaikan HM tidak wajar/);
    assert.deepEqual([p.aktual,p.estimasi,p.sisaHm,p.hmPlanNext,p.tglPlan],[null,null,null,null,null]);
    assert.equal(r.kpis.overdue,0);assert.equal(r.kpis.cekHm,1);assert.equal(records[1].hm,9000);
  });
  it("internal reset cannot become 500 HM lifetime or a qualifying average despite plausible endpoints",()=>{
    const records=[ev(1,"2026-12-01",1000,true),ev(2,"2026-12-01",1000),ev(3,"2026-12-09",1150),ev(4,"2026-12-15",1100),ev(5,"2026-12-31",1500),ev(6,"2026-12-31",1500,true)];
    const p=meter(records).parts[0],log=hmLogSummary(records,unit.cn,"2026-12-31");
    assert.equal(p.lifetimeRiwayat,null);assert.equal(p.lifetimeReplacementDate,"2026-12-31");assert.equal(p.lifetimeReplacementHm,1500);
    assert.equal(p.aktual,null);assert.equal(p.status,null);
    assert.equal(log.qualifies,false);assert.equal(log.avg,null);assert.match(log.qualityIssue??"",/HM turun/);
  });
  it("future replacement remains audit history without displacing today's installed part",()=>{
    const r=meter([ev(1,"2026-12-01",1000,true),ev(2,"2026-12-25",1200),ev(3,"2027-01-05",1300,true)]);
    assert.equal(r.kpis.partAktif,1);assert.equal(r.parts[0].aktif,true);assert.equal(r.parts[0].hmTerakhir,1200);
    assert.equal(r.parts[1].aktif,false);assert.equal(r.parts[1].ket,"Tanggal perlu dicek");assert.equal(r.parts[1].tglPlan,null);
    assert.ok(!r.trend.some(p=>p.month==="2027-01"));
  });
  it("unrelated anomaly after replacement does not erase completed interval",()=>{
    const r=meter([ev(1,"2026-12-01",1000,true),ev(2,"2026-12-20",1300,true),ev(3,"2026-12-30",9000)]);
    assert.equal(r.parts[0].lifetimeRiwayat,300);assert.equal(r.parts[0].lifetimeIssue,null);assert.equal(r.parts[0].aktual,null);
    assert.equal(r.parts[1].status,"CEK HM");
  });
});
