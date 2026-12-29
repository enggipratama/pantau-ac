#!/usr/bin/env node
/**
 * Create a new disposable local PGlite test DB only. No DATABASE_URL connection,
 * no live exports, no reuse of an existing database. Legacy data-bearing
 * migrations contribute schema only; fixtures are fully synthetic.
 */
import {mkdtemp, readdir, readFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {PGlite} from "@electric-sql/pglite";
import {fileURLToPath} from "node:url";
export function demoSchemaSql(name,sql) {
  if(name==="0002_ac_monitoring.sql"){
    const marker=sql.indexOf("-- seed from MONITORING_AC_v6");
    if(marker<0)throw Error("Legacy seed boundary changed; inspect migration before demo creation.");
    return sql.slice(0,marker);
  }
  if(name==="0004_hm_optional.sql")return "alter table events alter column hm drop not null;";
  return sql;
}
async function createDemo(){
  const directory=await mkdtemp(join(tmpdir(),"pantau-ac-synthetic-"));
  const pg=new PGlite(directory);await pg.waitReady;
  try{
    const migrations=new URL("../migrations/",import.meta.url);
    await pg.exec("create table _migrations (name text primary key, applied_at timestamptz not null default now())");
    for(const name of (await readdir(migrations)).filter(x=>x.endsWith(".sql")).sort()){
      const sql=demoSchemaSql(name,await readFile(new URL(name,migrations),"utf8"));
      await pg.transaction(async tx=>{await tx.exec(sql);await tx.query("insert into _migrations(name) values ($1)",[name]);});
    }
    // Existing initial site only in this brand-new local synthetic DB.
    await pg.exec("update sites set kode='audit-a',nama='Demo Site A',lokasi='Data sintetis' where kode='maco'");
    await pg.exec("insert into sites(kode,nama,lokasi) values ('audit-b','Demo Site B','Data sintetis')");
    for(const site of (await pg.query("select id,kode from sites where kode in ('audit-a','audit-b')")).rows){
      await pg.query("insert into categories(site_id,nama,avg_hm_hari) values ($1,'DEMO TRUCK',20)",[site.id]);
      await pg.query("insert into problems(site_id,nama,work_category_code) values ($1,'PS 250','ps250'),($1,'AC demo','breakdown-unschedule')",[site.id]);
      for(const part of ["FILTER DEMO","KOMPRESOR DEMO","SEAL DEMO","BELT DEMO"])await pg.query("insert into components(site_id,nama,spo_hm) values ($1,$2,500)",[site.id,part]);
      const ids=["DEMO-SAMA","DEMO-"+site.kode.toUpperCase()+"-01","DEMO-"+site.kode.toUpperCase()+"-02","DEMO-"+site.kode.toUpperCase()+"-03"];
      for(const cn of ids)await pg.query("insert into units(site_id,cn_unit,eq_model,eq_type,kategori,section,status) values ($1,$2,'MODEL DEMO','DEMO TRUCK','DEMO TRUCK','Section Demo','Aktif')",[site.id,cn]);
      const day=(offset)=>new Date(Date.now()+offset*86400000+8*3600000).toISOString().slice(0,10);
      const rows=[
        [ids[0],day(-40),1000,"FILTER DEMO","AC demo"],
        [ids[1],day(-40),2000,"KOMPRESOR DEMO","PS 250"],
        [ids[2],day(-2),3000,"SEAL DEMO","PS 250"],
        [ids[3],day(-5),null,"BELT DEMO","AC demo"],
      ];
      for(const [cn,tanggal,hm,komponen,problem] of rows)await pg.query("insert into events(site_id,jenis,cn_unit,tanggal,hm,komponen,problem) values ($1,'GANTI KOMPONEN',$2,$3,$4,$5,$6)",[site.id,cn,tanggal,hm,komponen,problem]);
      for(const [cn,date,hm] of [[ids[0],day(-20),1400],[ids[0],day(-5),1700],[ids[1],day(-20),2100],[ids[2],day(-1),3020]])await pg.query("insert into events(site_id,jenis,cn_unit,tanggal,hm) values ($1,'UPDATE HM',$2,$3,$4)",[site.id,cn,date,hm]);
      await pg.query("insert into part_backlogs(site_id,cn_unit,component_name,kind,note,qty_needed,pic,target_date) values ($1,$2,'FILTER DEMO','corrective',$3,2,'PIC Demo',$4)",[site.id,ids[0],site.kode==="audit-a"?"MARKER-ALFA":"MARKER-BETA",day(3)]);
    }
    const real=(await pg.query("select count(*)::int n from units where cn_unit not like 'DEMO-%'")).rows[0].n;
    if(real!==0)throw Error("Unintended non-synthetic unit in new demo.");
    console.log(directory);
  }finally{await pg.close();}
}
if(process.argv[1]===fileURLToPath(import.meta.url))await createDemo();
