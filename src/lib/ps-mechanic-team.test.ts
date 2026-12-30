import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import type { Sql } from "./db";
import { activePsMechanicNames, mechanicTeamIds, readPsMechanicTeams, writePsMechanicTeam } from "./ps-mechanic-team";
test("legacy mechanic fallback, unique IDs and explicit empty selection",()=>{
  assert.deepEqual(mechanicTeamIds(1),[1]);
  assert.deepEqual(mechanicTeamIds(null),[]);
  assert.deepEqual(mechanicTeamIds(1,[2,3,2]),[2,3]);
  assert.deepEqual(mechanicTeamIds(1,[]),[]);
});
test("team persistence keeps plan and actual separated, site scoped, restricts employee deletion and cascades plan deletion",async()=>{
 const db=new PGlite();
 const run=async<T>(strings:TemplateStringsArray,...values:unknown[])=>{
   const sql=strings.reduce((s,part,i)=>s+(i?"$"+i:"")+part,"");
   return (await db.query<T>(sql,values)).rows;
 };
 const tx=run as Sql;
 try{
   await db.exec(`create table employees(id bigint primary key,full_name text,status text);create table employee_sites(employee_id bigint,site_id integer,active boolean);create table ps_service_plans(id bigint primary key,site_id integer,cn_unit text,milestone_hm int,assigned_employee_id bigint references employees(id));insert into employees values(1,'A','Aktif'),(2,'B','Aktif'),(3,'C','Aktif'),(4,'D','Nonaktif');insert into employee_sites values(1,1,true),(2,1,true),(3,2,true),(4,1,true),(3,1,false);insert into ps_service_plans values(10,1,'QA',250,1),(20,2,'QA',250,3);`);
   assert.equal(await activePsMechanicNames(tx,1,[1,2]),"A, B");
   assert.equal(await activePsMechanicNames(tx,1,[1,3]),null);
   assert.equal(await activePsMechanicNames(tx,1,[4]),null);
   assert.deepEqual(await readPsMechanicTeams(tx,1),[]);
   await assert.rejects(writePsMechanicTeam(tx,1,"QA",250,"assigned",[1,2]),/belum tersedia/);
   await db.exec(readFileSync(new URL("../../migrations/0029_ps_mechanic_teams.sql",import.meta.url),"utf8"));
   await writePsMechanicTeam(tx,1,"QA",250,"assigned",[1,2]);
   await writePsMechanicTeam(tx,1,"QA",250,"actual",[2,1]);
   await writePsMechanicTeam(tx,2,"QA",250,"assigned",[3]);
   const rows=await readPsMechanicTeams(tx,1);
   assert.deepEqual(rows.filter(r=>r.role==="assigned").map(r=>Number(r.employee_id)),[1,2]);
   assert.deepEqual(rows.filter(r=>r.role==="actual").map(r=>Number(r.employee_id)),[1,2]);
   assert.equal((await readPsMechanicTeams(tx,2)).length,1);
   await assert.rejects(db.exec("delete from employees where id=2"),/foreign key/);
   await writePsMechanicTeam(tx,1,"QA",250,"actual",[]);
   assert.equal((await readPsMechanicTeams(tx,1)).length,2);
   await db.exec("delete from ps_service_plans where id=10");
   assert.equal((await readPsMechanicTeams(tx,1)).length,0);
   assert.equal((await readPsMechanicTeams(tx,2)).length,1);
 }finally{await db.close();}
});
