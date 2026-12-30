/**
 * Roles (multi-site): viewer (per site, or every site = viewer_all), admin
 * site, super admin. Pure rules + a static check that every server function
 * asks the server-side guard first. The live HTTP checks are e2e/roles.e2e.mjs.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  accentIssue,
  canCompare,
  canWrite,
  contrastRatio,
  effectiveRole,
  firstAccountAllowed,
  parseSuperAdminEmails,
  leavesNoSuperAdmin,
  sniffImage,
  tempPassword,
  visibleSites,
  type SiteRole,
  type Viewer,
} from "@/lib/site-rules";
import { randomBytes } from "node:crypto";

const A = { id: 1, kode: "maco", nama: "SIS Maco", aktif: true };
const B = { id: 2, kode: "b", nama: "Site B", aktif: true };
const OFF = { id: 3, kode: "off", nama: "Lama", aktif: false };
const user = (over: Partial<Viewer> = {}): Viewer => ({ id: "u", email: "u@x.test", name: "U", globalRole: null, aktif: true, mustChangePassword: false, ...over });
const grants = (entries: Array<[number, SiteRole]>) => new Map(entries);

describe("effectiveRole", () => {
  it("admin site writes only its own site", () => {
    const g = grants([[1, "admin"]]);
    assert.equal(effectiveRole(user(), A, g), "admin");
    assert.equal(effectiveRole(user(), B, g), null);
    assert.equal(canWrite(effectiveRole(user(), A, g)), true);
  });
  it("viewer reads, never writes", () => {
    const role = effectiveRole(user(), A, grants([[1, "viewer"]]));
    assert.equal(role, "viewer");
    assert.equal(canWrite(role), false);
  });
  it("viewer_all reads every active site, including one created later, without grants", () => {
    const v = user({ globalRole: "viewer_all" });
    const later = { id: 99, kode: "baru", nama: "Baru", aktif: true };
    for (const s of [A, B, later]) {
      assert.equal(effectiveRole(v, s, grants([])), "viewer_all");
      assert.equal(canWrite(effectiveRole(v, s, grants([]))), false);
    }
    assert.equal(effectiveRole(v, OFF, grants([])), null);
    assert.equal(canCompare(v), true);
  });
  it("super admin: every site incl. inactive, writes", () => {
    const s = user({ globalRole: "superadmin" });
    for (const site of [A, B, OFF]) assert.equal(canWrite(effectiveRole(s, site, grants([]))), true);
  });
  it("inactive account: nothing", () => {
    assert.equal(effectiveRole(user({ aktif: false, globalRole: "superadmin" }), A, grants([])), null);
    assert.equal(canCompare(user({ aktif: false, globalRole: "viewer_all" })), false);
  });
  it("a plain site user cannot compare; picker lists only granted sites", () => {
    assert.equal(canCompare(user()), false);
    assert.deepEqual(visibleSites(user(), [A, B, OFF], grants([[2, "viewer"]])).map((s) => s.kode), ["b"]);
  });
});

describe("first account (self-signup) locked to SUPER_ADMIN_EMAILS", () => {
  const env = " Haru@Example.test , second@x.test,, ";
  it("parses comma list, trimmed, case-insensitive", () => {
    assert.deepEqual([...parseSuperAdminEmails(env)], ["haru@example.test", "second@x.test"]);
    assert.equal(parseSuperAdminEmails(undefined).size, 0);
    assert.equal(parseSuperAdminEmails("  , ").size, 0);
  });
  it("allowed email may create the first account", () => {
    assert.equal(firstAccountAllowed("haru@example.test", 0, env), true);
    assert.equal(firstAccountAllowed("  HARU@EXAMPLE.TEST ", 0, env), true);
  });
  it("any other email is rejected even when no users exist", () => {
    assert.equal(firstAccountAllowed("intruder@example.test", 0, env), false);
    assert.equal(firstAccountAllowed("", 0, env), false);
    assert.equal(firstAccountAllowed(null, 0, env), false);
  });
  it("closed once any user exists, even for an allowed email", () => {
    assert.equal(firstAccountAllowed("haru@example.test", 1, env), false);
  });
  it("fails closed when SUPER_ADMIN_EMAILS is unset or empty", () => {
    assert.equal(firstAccountAllowed("haru@example.test", 0, undefined), false);
    assert.equal(firstAccountAllowed("haru@example.test", 0, ""), false);
    assert.equal(firstAccountAllowed("haru@example.test", 0, " , "), false);
  });
});

describe("last super admin guard", () => {
  it("refuses to demote or deactivate the only active super admin", () => {
    assert.equal(leavesNoSuperAdmin(["s1"], "s1", { globalRole: null, aktif: true }), true);
    assert.equal(leavesNoSuperAdmin(["s1"], "s1", { globalRole: "superadmin", aktif: false }), true);
    assert.equal(leavesNoSuperAdmin(["s1"], "s1", { globalRole: "viewer_all", aktif: true }), true);
  });
  it("allows it when another active super admin remains, and for non-super users", () => {
    assert.equal(leavesNoSuperAdmin(["s1", "s2"], "s1", { globalRole: null, aktif: false }), false);
    assert.equal(leavesNoSuperAdmin(["s1"], "u", { globalRole: null, aktif: false }), false);
    assert.equal(leavesNoSuperAdmin(["s1"], "s1", { globalRole: "superadmin", aktif: true }), false);
  });
});

describe("branding checks", () => {
  it("WCAG contrast", () => {
    assert.equal(contrastRatio("#000000", "#ffffff").toFixed(0), "21");
    assert.equal(accentIssue("#1b4f5c"), null);
    assert.match(accentIssue("#9fd3e0") ?? "", /Kontras kurang/);
    assert.match(accentIssue("blue") ?? "", /#RRGGBB/);
  });
  it("image type from magic bytes; SVG refused", () => {
    assert.equal(sniffImage(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0])), "png");
    assert.equal(sniffImage(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0])), "jpeg");
    assert.equal(sniffImage(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>')), null);
  });
  it("temporary password: 16 chars, unambiguous alphabet", () => {
    const pw = tempPassword((n) => randomBytes(n));
    assert.match(pw, /^[A-HJ-NP-Za-km-z2-9]{16}$/);
    assert.notEqual(pw, tempPassword((n) => randomBytes(n)));
  });
});

describe("independent loading branding",()=>{
  it("uses legacy web branding until dedicated fields exist and honours an intentionally blank subtitle",async()=>{
    const {resolveLoadingBrand,loadingLetterDelay}=await import("./loading-brand.ts");
    assert.deepEqual(resolveLoadingBrand(new Map(),"Monitoring Part","PT MEKTEK"),{loadingTitle:"Monitoring Part",loadingSubtitle:"PT MEKTEK"});
    const custom=new Map([["brand.loading_title","MEKTEK"],["brand.loading_subtitle",""]]);
    assert.deepEqual(resolveLoadingBrand(custom,"Website changed","Other subtitle"),{loadingTitle:"MEKTEK",loadingSubtitle:""});
    assert.ok(loadingLetterDelay(39,40,1500)+550<=1500*.8);
  });
  it("matches Safari theme color to the loading surface and restores it on exit",async()=>{
    const {setLoadingThemeColor}=await import("./loading-brand.ts");
    const attrs=new Map<string,string>([["content","#f6f3ee"]]);
    let removed=false, appended=false;
    const meta={getAttribute:(name:string)=>attrs.get(name)??null,setAttribute:(name:string,value:string)=>attrs.set(name,value),removeAttribute:(name:string)=>attrs.delete(name),remove:()=>{removed=true;}};
    const doc={querySelector:()=>meta,createElement:()=>meta,head:{append:()=>{appended=true;}}} as unknown as Document;
    const same=setLoadingThemeColor(doc,"#f6f3ee");
    assert.equal(attrs.get("content"),"#f6f3ee");
    same();
    assert.equal(attrs.get("content"),"#f6f3ee");
    const cleanup=setLoadingThemeColor(doc,"#211b4f");
    assert.equal(attrs.get("content"),"#211b4f");
    cleanup();
    assert.equal(attrs.get("content"),"#f6f3ee");
    attrs.set("content","#211b4f");
    setLoadingThemeColor(doc,"#211b4f")();
    assert.equal(attrs.get("content"),"#f6f3ee");
    const newCleanup=setLoadingThemeColor(doc,"#07515c");
    attrs.set("content","#123456");
    newCleanup();
    assert.equal(attrs.get("content"),"#123456");
    const missing={...doc,querySelector:()=>null} as unknown as Document;
    const remove=setLoadingThemeColor(missing,"#07515c");
    assert.equal(appended,true);
    remove();
    assert.equal(removed,true);
    const source=readFileSync("src/components/app-loading.tsx","utf8");
    assert.match(source,/app-loading-screen[^"]*bg-bg[^"]*text-steel/);
    assert.match(source,/setLoadingThemeColor\(document,PAGE_BG\)/);
    assert.match(readFileSync("src/styles.css","utf8"),/html:has\(\.app-loading-screen\), body:has\(\.app-loading-screen\)\s*\{\s*background: var\(--color-bg\)/);
  });
  it("freezes legacy loading text once, then preserves it across web and icon settings changes",async()=>{
    const {PGlite}=await import("@electric-sql/pglite");
    const {freezeLoadingBranding}=await import("./loading-brand-store.ts");
    const db=new PGlite();
    const sql=async<T>(strings:TemplateStringsArray,...params:unknown[])=>((await db.query<T>(strings.reduce((s,p,i)=>s+(i?"$"+i:"")+p,""),params)).rows);
    const tx=sql as unknown as import("./db").Sql;
    try{
      await db.exec("create table app_settings(key text primary key,value text not null);insert into app_settings values('brand.name','Monitoring Part'),('brand.short_name','Monitor AC'),('brand.subtitle','PT MEKTEK')");
      const rows=async()=>new Map((await db.query<{key:string;value:string}>("select key,value from app_settings")).rows.map(r=>[r.key,r.value]));
      await freezeLoadingBranding(tx,await rows());
      let map=await rows();
      assert.equal(map.get("brand.loading_title"),"Monitoring Part");
      assert.equal(map.get("brand.loading_subtitle"),"PT MEKTEK");
      await db.exec("update app_settings set value='New Website' where key='brand.name';update app_settings set value='New Icon' where key='brand.short_name'");
      await freezeLoadingBranding(tx,await rows());
      map=await rows();
      assert.equal(map.get("brand.loading_title"),"Monitoring Part");
      assert.equal(map.get("brand.loading_subtitle"),"PT MEKTEK");
      assert.equal(map.get("brand.short_name"),"New Icon");
      await db.exec("update app_settings set value='MEKTEK' where key='brand.loading_title';update app_settings set value='' where key='brand.loading_subtitle'");
      await freezeLoadingBranding(tx,await rows());
      map=await rows();
      assert.equal(map.get("brand.loading_title"),"MEKTEK");assert.equal(map.get("brand.loading_subtitle"),"");
    }finally{await db.close();}
  });
});

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");
const serverFns = (src: string) =>
  [...src.matchAll(/export const (\w+) = createServerFn\(\{ method: "(GET|POST)" \}\)([\s\S]*?)(?=\nexport |\n\/\*|$)/g)].map((m) => ({ name: m[1], method: m[2], body: m[3] }));

describe("server function guards", () => {
  const api = serverFns(read("./api.ts"));
  const settings = serverFns(read("./settings-api.ts"));
  const session = serverFns(read("./session-api.ts"));
  it("finds them", () => {
    assert.ok(api.length >= 14, `api ${api.length}`);
    assert.ok(settings.length >= 9, `settings ${settings.length}`);
  });
  it("site data: signed in + requireSite; writes need 'write'", () => {
    for (const fn of api.filter((f) => f.name !== "getSignUpStatus")) {
      assert.match(fn.body, /\.middleware\(\[signedIn\]\)/, fn.name);
      if (fn.method === "POST") assert.match(fn.body, /access\(context\.userId, data\.site, "write"\)/, `${fn.name} must require write`);
      else assert.match(fn.body, /access\(context\.userId, data\.site, "read"\)/, fn.name);
    }
  });
  it("Pengaturan: every function calls superAdmin first", () => {
    for (const fn of settings) {
      assert.match(fn.body, /\.middleware\(\[signedIn\]\)/, fn.name);
      assert.match(fn.body, /await superAdmin\(context\.userId\)/, fn.name);
    }
  });
  it("session functions: compare needs requireCompare, the rest are the caller's own", () => {
    const compare = session.find((f) => f.name === "getCompare");
    assert.match(compare?.body ?? "", /requireCompare\(context\.userId\)/);
    for (const name of ["setActiveSite", "changeOwnPassword"]) assert.match(session.find((f) => f.name === name)?.body ?? "", /\.middleware\(\[signedIn\]\)/, name);
  });
});
