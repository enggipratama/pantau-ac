import { chromium } from 'playwright-core'; import fs from 'fs';
fs.mkdirSync('/tmp/audit2',{recursive:true});
const b=await chromium.launch({executablePath:process.env.HOME+'/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell'});
const ctx=await b.newContext({viewport:{width:1440,height:900}}); const p=await ctx.newPage();
await p.goto('http://localhost:8080/login',{waitUntil:'networkidle'}); await p.waitForSelector('input[type=email]');
await p.fill('input[type=email]','qa@local.test'); await p.fill('input[type=password]','qa-password-123');
await p.click('button[type=submit]'); await p.waitForTimeout(3500);
const routes=[['/','hari-ini'],['/input','catat'],['/monitoring','daftar'],['/backlog','backlog'],['/kebutuhan-part','kebutuhan'],['/tren','tren'],['/hm','hm'],['/master','master'],['/karyawan','karyawan'],['/chat','chat'],['/panduan','panduan'],['/pengaturan','pengaturan']];
for(const w of [320,390,768,1024,1440]){
 await p.setViewportSize({width:w,height:900});
 for(const [u,n] of routes){
  await p.goto('http://localhost:8080'+u).catch(()=>{}); await p.waitForTimeout(1100);
  const m=await p.evaluate(()=>({ov:document.documentElement.scrollWidth-innerWidth,h:document.documentElement.scrollHeight,small:[...document.querySelectorAll('button')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.width<32&&r.height>0}).length}));
  console.log(w,n,'ov',m.ov,'h',m.h,'btn<32',m.small);
  await p.screenshot({path:`/tmp/audit2/${w}-${n}.png`});
 }
}
await b.close();