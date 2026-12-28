import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL("../"+p, import.meta.url), "utf8");
const css = read("src/styles.css"), variants = read("src/lib/button-style.ts");
const tones = [...variants.matchAll(/\b([a-z]+): "badge-tone-([a-z]+)"/g)].map(m=>m[2]);
function luminance(color){
  const rgb=color.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
  return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
}
function contrast(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
test("each semantic badge has a distinct solid accessible palette in light and dark themes",()=>{
  assert.equal(tones.length,15);
  for(const theme of ["light","dark"]){
    const colors=new Set();
    for(const tone of tones){
      const rows=[...css.matchAll(new RegExp("\\.badge-tone-"+tone+"\\s*\\{\\s*--badge-bg:\\s*(#[0-9a-f]{6});\\s*--badge-fg:\\s*(#[0-9a-f]{6});\\s*--badge-border:\\s*(#[0-9a-f]{6});","gi"))];
      assert.equal(rows.length,2,tone);
      const [,bg,fg,border]=rows[theme==="light"?0:1];
      assert.ok(contrast(bg,fg)>=4.5,`${theme} ${tone}: ${contrast(bg,fg).toFixed(2)}:1`);
      assert.ok(!colors.has(bg),`${theme} duplicate fill ${tone}`);colors.add(bg);
      assert.match(border,/^#[0-9a-f]{6}$/i);
    }
  }
});
test("badges keep compact sizing and consistent data-tone; custom chat badges use the same palette",()=>{
  const b=read("src/components/ui/badge.tsx"),custom=read("src/components/chat-custom-badge.tsx");
  assert.match(css,/\[data-slot="badge"\] \{[\s\S]*?height: 20px; min-height: 20px; max-height: 20px;/);
  assert.match(b,/data-tone=\{tone \?\? "neutral"\}/);
  assert.match(custom,/tone=\{TONE\[badge.tone\] \|\| TONE.steel\}/);
  assert.doesNotMatch(custom,/bg-sky|bg-emerald|bg-violet/);
});
test("work category, operational states, role and notification colors are deliberate",()=>{
  const s=read("src/lib/badge-semantics.ts");
  assert.match(s,/ps250:"info", ps500:"progress", ps1000:"scheduled", ps2000:"hm"/);
  assert.match(s,/\bnew:"neutral", requested:"prepare", ordered:"scheduled", shipping:"progress", partial:"warning", available:"ok"/);
  assert.match(s,/baseline:"warning", hm:"hm", overdue:"overdue", due:"urgent", upcoming:"ok", pending:"prepare"/);
  assert.match(s,/expired:"overdue", today:"urgent", mcu:"prepare", upcoming:"ok"/);
  assert.match(read("src/components/ui/badge.tsx"),/superadmin:.*tone: "privilege"/);
  assert.match(read("src/components/shell.tsx"),/bg-unread[^"]*text-white/);
});
