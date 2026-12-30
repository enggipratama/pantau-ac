import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {deviceClock,deviceTimestamp,deviceZoneLabel} from "../src/lib/device-time.ts";
import {todayInWita} from "../src/lib/engine.ts";

const instant = new Date("2026-12-30T10:15:00Z");
test("clock displays the same instant in Indonesian device time zones",()=>{
  for(const [timeZone,time,zone] of [
    ["Asia/Jakarta","17:15:00","WIB"],
    ["Asia/Pontianak","17:15:00","WIB"],
    ["Asia/Makassar","18:15:00","WITA"],
    ["Asia/Jayapura","19:15:00","WIT"],
  ]){
    assert.deepEqual(deviceClock(instant,{seconds:true,timeZone}),{
      time,zone,date:"Rab, 30 Des 2026",
    });
  }
});
test("device clock and site calendar can differ across midnight without changing the business day",()=>{
  const value=new Date("2026-12-30T16:30:00Z");
  const jakarta=deviceClock(value,{timeZone:"Asia/Jakarta"});
  const makassar=deviceClock(value,{timeZone:"Asia/Makassar"});
  assert.equal(jakarta.time,"23:30");assert.equal(jakarta.date,"Rab, 30 Des 2026");
  assert.equal(makassar.time,"00:30");assert.equal(makassar.date,"Kam, 31 Des 2026");
  assert.equal(todayInWita(value),"2026-12-31");
});
test("outside Indonesia labels include real UTC offsets, including DST and fractional offsets",()=>{
  assert.equal(deviceZoneLabel(instant,"America/New_York"),"UTC-5");
  assert.equal(deviceZoneLabel(new Date("2026-07-01T10:00:00Z"),"America/New_York"),"UTC-4");
  assert.equal(deviceZoneLabel(instant,"Asia/Kolkata"),"UTC+5:30");
  assert.equal(deviceZoneLabel(instant,"UTC"),"UTC");
});
test("chat and session timestamp conversion preserves instant and avoids invalid dates",()=>{
  const value="2026-12-30T16:30:00Z";
  assert.equal(deviceTimestamp(value,{date:true,zone:true,year:true,timeZone:"Asia/Jakarta"}),"30 Des 2026 · 23:30 WIB");
  assert.equal(deviceTimestamp(value,{date:true,zone:true,year:true,timeZone:"Asia/Makassar"}),"31 Des 2026 · 00:30 WITA");
  assert.equal(deviceTimestamp("invalid"),"—");
  assert.equal(deviceTimestamp(null),"—");
});
test("default display timezone is actually read from the runtime device",()=>{
  for(const [TZ,expected] of [["Asia/Jakarta","17:15 WIB"],["Asia/Makassar","18:15 WITA"],["Asia/Jayapura","19:15 WIT"]]){
    const run=spawnSync(process.execPath,["--input-type=module","-e",`import {deviceClock} from './src/lib/device-time.ts'; const c=deviceClock(new Date('2026-12-30T10:15:00Z'));console.log(c.time+' '+c.zone)`],{cwd:new URL("..",import.meta.url),env:{...process.env,TZ},encoding:"utf8"});
    assert.equal(run.status,0,run.stderr);assert.equal(run.stdout.trim(),expected);
  }
});
test("all live clocks use device time after hydration, operational calculations are untouched",()=>{
  for(const path of ["src/components/shell.tsx","src/components/error-pages.tsx","src/routes/_app/index.tsx"]){
    const source=readFileSync(new URL("../"+path,import.meta.url),"utf8");
    assert.match(source,/deviceClock\(now/);
    assert.match(source,/useState<Date\s*\|\s*null>\(null\)/);
    assert.doesNotMatch(source,/timeZone:\s*"Asia\/Makassar"/);
  }
  for(const path of ["src/components/device-sessions.tsx","src/routes/_app/chat.tsx"]){
    assert.match(readFileSync(new URL("../"+path,import.meta.url),"utf8"),/deviceTimestamp\(/);
  }
  assert.match(readFileSync(new URL("../src/lib/backlog-rules.ts",import.meta.url),"utf8"),/Asia\/Makassar/);
});
