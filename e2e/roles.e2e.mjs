#!/usr/bin/env node
/**
 * Multi-site role check against a running app on a THROWAWAY database
 * (default http://localhost:8080). Everything is checked on the SERVER by
 * calling the server functions directly, not only by looking at the UI.
 *
 *   E2E_ADMIN_EMAIL=... E2E_ADMIN_PASSWORD=... npm run test:e2e
 *
 * Fresh database expected (the first account becomes super admin). The server
 * must run with SUPER_ADMIN_EMAILS containing E2E_ADMIN_EMAIL; set
 * E2E_SIGNUP_CLOSED=1 against a server WITHOUT SUPER_ADMIN_EMAILS to check that
 * self-signup is fully closed (fail closed). Run the dev
 * server against a local Postgres (DATABASE_URL=postgresql://…localhost…) so the
 * login rate limit is active, or PGLite (PGLITE_DATA_DIR=/tmp/x) without it
 * (set E2E_SKIP_RATE_LIMIT=1). Needs Chrome (CHROME_PATH, default /usr/bin/google-chrome).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:8080";
const EMAIL = process.env.E2E_ADMIN_EMAIL;
const PASSWORD = process.env.E2E_ADMIN_PASSWORD;
const NEW_PASSWORD = `${PASSWORD}-baru`;

/** Minimal seroval encoder for plain JSON values (the server-fn wire format). */
function enc(v, st) {
  if (v === null) return { t: 2, s: 0 };
  if (v === undefined) return { t: 2, s: 1 };
  if (v === true) return { t: 2, s: 2 };
  if (v === false) return { t: 2, s: 3 };
  if (typeof v === "string") return { t: 1, s: v };
  if (typeof v === "number") return { t: 0, s: v };
  const i = st.i++;
  if (Array.isArray(v)) return { t: 9, i, a: v.map((x) => enc(x, st)), o: 0 };
  return { t: 10, i, p: { k: Object.keys(v), v: Object.values(v).map((x) => enc(x, st)) }, o: 0 };
}
const FILES = { api: "/src/lib/api.ts", session: "/src/lib/session-api.ts", settings: "/src/lib/settings-api.ts" };
const GETS = new Set(["getSnapshot", "getSettings", "getCompare", "getAppContext", "listAudit", "getBranding", "getSignUpStatus"]);

/** Call a server function from inside `page` (its cookies). Returns { status, text, ok }. */
async function call(page, file, name, data) {
  const id = Buffer.from(JSON.stringify({ file: `${FILES[file]}?tss-serverfn-split`, export: `${name}_createServerFn_handler` })).toString("base64url");
  const payload = JSON.stringify({ t: enc(data === undefined ? { context: { bearerToken: undefined } } : { data, context: { bearerToken: undefined } }, { i: 0 }), f: 127, m: [] });
  const method = GETS.has(name) ? "GET" : "POST";
  const res = await page.evaluate(
    async ({ url, method, payload }) => {
      const r = await fetch(method === "GET" ? `${url}?payload=${encodeURIComponent(payload)}` : url, {
        method,
        body: method === "POST" ? payload : undefined,
        headers: { "content-type": "application/json", "x-tsr-serverfn": "true", accept: "application/json" },
      });
      return { status: r.status, text: await r.text() };
    },
    { url: `/_serverFn/${id}`, method, payload },
  );
  return { ...res, forbidden: /"s":"Forbidden"/.test(res.text), unauthorized: /Unauthorized/.test(res.text), passwordChange: /PasswordChangeRequired/.test(res.text) };
}
const assertForbidden = (r, what) => assert.ok(r.status === 403 && r.forbidden && !r.unauthorized, `${what}: expected 403 Forbidden, got ${r.status} ${r.text.slice(0, 200)}`);
const assertAllowed = (r, what) => assert.ok(r.status === 200 && !r.forbidden && !r.unauthorized && !r.passwordChange, `${what}: expected allowed, got ${r.status} ${r.text.slice(0, 200)}`);

let ipSeq = 10;
async function newPage(browser, viewport) {
  // One client IP per person, like real users (the login limit counts per IP).
  const ctx = await browser.newContext({ viewport, extraHTTPHeaders: { "x-forwarded-for": `10.20.0.${ipSeq++}` } });
  return ctx.newPage();
}

async function signIn(page, email, password) {
  await page.goto(BASE + "/login");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Kata sandi").fill(password);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 });
  await page.waitForLoadState("networkidle");
}

async function changePassword(page, temp) {
  assert.equal(new URL(page.url()).pathname, "/ganti-password", "temporary password forces a change");
  await page.getByLabel("Kata sandi sementara").fill(temp);
  await page.getByLabel("Kata sandi baru (min. 8 karakter)").fill(NEW_PASSWORD);
  await page.getByLabel("Ulangi kata sandi baru").fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Simpan kata sandi baru" }).click();
  await page.waitForURL((u) => u.pathname !== "/ganti-password", { timeout: 30000 });
}

/** Pengaturan > User & akses > Tambah user, returns the temporary password. */
async function createUser(admin, { name, email, access, grants = {} }) {
  await admin.goto(BASE + "/pengaturan?tab=user");
  await admin.waitForLoadState("networkidle");
  await admin.getByRole("button", { name: "Tambah user" }).click();
  const modal = admin.getByRole("dialog", { name: "Tambah user" });
  await modal.getByLabel("Nama").fill(name);
  await modal.getByLabel("Email").fill(email);
  await modal.getByRole("radio", { name: access }).click();
  for (const [site, role] of Object.entries(grants)) {
    await modal.getByRole("combobox", { name: `Akses ${site}` }).click();
    await admin.getByRole("option", { name: role, exact: true }).click();
  }
  await modal.getByRole("button", { name: "Buat user" }).click();
  const secret = admin.getByTestId("temp-password");
  await secret.waitFor({ timeout: 15000 });
  const temp = (await secret.innerText()).trim();
  await admin.getByRole("button", { name: "Selesai" }).click();
  return temp;
}

async function createSite(admin, kode, nama) {
  await admin.goto(BASE + "/pengaturan?tab=site");
  await admin.waitForLoadState("networkidle");
  await admin.getByRole("button", { name: "Tambah site" }).click();
  const modal = admin.getByRole("dialog", { name: "Tambah site" });
  await modal.getByLabel("Kode (huruf kecil, angka, -)").fill(kode);
  await modal.getByLabel("Nama site").fill(nama);
  await modal.getByRole("button", { name: "Buat site" }).click();
  await modal.waitFor({ state: "hidden", timeout: 15000 });
}

const HM = (site, hm) => ({ site, jenis: "UPDATE HM", cn: "CP010-0004", tanggal: "2026-11-01", hm, lines: [] });

const SIGNUP_CLOSED = process.env.E2E_SIGNUP_CLOSED === "1";

test("SUPER_ADMIN_EMAILS unset: self-signup fully closed, even on a fresh database", { skip: SIGNUP_CLOSED ? false : "set E2E_SIGNUP_CLOSED=1 (server without SUPER_ADMIN_EMAILS)" }, async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", args: ["--no-sandbox"] });
  try {
    const guest = await newPage(browser);
    for (const email of [EMAIL ?? "haru@example.test", "someone@example.test"]) {
      const res = await guest.request.post(BASE + "/api/auth/sign-up/email", { data: { name: "X", email, password: "abcdefgh123" }, headers: { origin: BASE } });
      assert.equal(res.status(), 403, `${email}: expected 403, got ${res.status()}`);
    }
    await guest.goto(BASE + "/login");
    await guest.waitForLoadState("networkidle");
    assert.equal(await guest.getByLabel("Nama").count(), 0, "no first-account form when SUPER_ADMIN_EMAILS is unset");
  } finally {
    await browser.close();
  }
});

test("multi-site roles, enforced on the server", { skip: SIGNUP_CLOSED ? "E2E_SIGNUP_CLOSED=1" : !EMAIL || !PASSWORD ? "set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD" : false }, async (t) => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", args: ["--no-sandbox"] });
  try {
    const guest = await newPage(browser);

    await t.test("signed out: every page goes to /login; data calls are 401", async () => {
      for (const path of ["/", "/monitoring", "/hm", "/tren", "/master", "/panduan", "/input", "/pengaturan", "/semua-site", "/unit/DT030-0191"]) {
        await guest.goto(BASE + path);
        await guest.waitForLoadState("networkidle");
        assert.equal(new URL(guest.url()).pathname, "/login", `${path} -> /login`);
      }
      const r = await call(guest, "api", "getSnapshot", { site: "maco" });
      assert.ok(r.unauthorized, `getSnapshot signed out: ${r.text.slice(0, 120)}`);
      assert.equal((await guest.request.get(BASE + "/api/health")).status(), 200);
    });

    // First account on a fresh database = super admin.
    const sa = await newPage(browser);
    await t.test("first account becomes super admin; sign-up then closes", async () => {
      // Locked to SUPER_ADMIN_EMAILS: another email is refused even on an empty database.
      const other = await guest.request.post(BASE + "/api/auth/sign-up/email", { data: { name: "X", email: "not-listed@example.test", password: "abcdefgh123" }, headers: { origin: BASE } });
      assert.equal(other.status(), 403, `non-listed email on a fresh database must be refused, got ${other.status()}`);
      assert.ok(/SIGN_UP_CLOSED/.test(await other.text()));
      await sa.goto(BASE + "/login");
      await sa.waitForLoadState("networkidle");
      assert.equal(await sa.getByLabel("Nama").count(), 1, "fresh database shows the first-account form");
      await sa.getByLabel("Nama").fill("Super Admin");
      await sa.getByLabel("Email").fill(EMAIL);
      await sa.getByLabel("Kata sandi").fill(PASSWORD);
      await sa.getByRole("button", { name: "Buat akun", exact: true }).click();
      await sa.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 });
      assertAllowed(await call(sa, "settings", "getSettings"), "super admin getSettings");
      const res = await guest.request.post(BASE + "/api/auth/sign-up/email", { data: { name: "X", email: "intruder@example.test", password: "abcdefgh123" }, headers: { origin: BASE } });
      assert.ok(res.status() >= 400, `sign-up after the first account must fail, got ${res.status()}`);
      await guest.goto(BASE + "/login");
      await guest.waitForLoadState("networkidle");
      assert.equal(await guest.getByLabel("Nama").count(), 0, "no sign-up form any more");
    });

    await createSite(sa, "uji-b", "Uji B");
    const temps = {
      adminA: await createUser(sa, { name: "Admin A", email: "admin-a@example.test", access: "Per site", grants: { "SIS Maco": "Admin site" } }),
      viewerA: await createUser(sa, { name: "Viewer A", email: "viewer-a@example.test", access: "Per site", grants: { "SIS Maco": "Lihat saja" } }),
      all: await createUser(sa, { name: "Lihat Semua", email: "all@example.test", access: "Semua site (lihat saja)" }),
      adminB: await createUser(sa, { name: "Admin B", email: "admin-b@example.test", access: "Per site", grants: { "Uji B": "Admin site" } }),
    };

    const adminA = await newPage(browser);
    const viewerA = await newPage(browser);
    const all = await newPage(browser);
    const adminB = await newPage(browser);
    await t.test("temporary password: data is blocked until it is changed", async () => {
      await signIn(adminA, "admin-a@example.test", temps.adminA);
      const blocked = await call(adminA, "api", "getSnapshot", { site: "maco" });
      assert.ok(blocked.passwordChange, `before the change: ${blocked.text.slice(0, 120)}`);
      await changePassword(adminA, temps.adminA);
      assertAllowed(await call(adminA, "api", "getSnapshot", { site: "maco" }), "after the change");
      for (const [page, email, key] of [[viewerA, "viewer-a@example.test", "viewerA"], [all, "all@example.test", "all"], [adminB, "admin-b@example.test", "adminB"]]) {
        await signIn(page, email, temps[key]);
        await changePassword(page, temps[key]);
      }
    });

    await t.test("admin site: writes its own site only (cross-site 403)", async () => {
      assertAllowed(await call(adminA, "api", "saveInput", HM("maco", 17001)), "admin A writes SIS Maco");
      assertForbidden(await call(adminA, "api", "getSnapshot", { site: "uji-b" }), "admin A reads Uji B");
      assertForbidden(await call(adminA, "api", "saveInput", HM("uji-b", 1)), "admin A writes Uji B");
      assertForbidden(await call(adminA, "api", "importEvents", { site: "uji-b", rows: [{ jenis: "UPDATE HM", cn: "CP010-0004", tanggal: "2026-11-01", hm: 1, komponen: null, problem: null }] }), "admin A imports into Uji B");
      assertForbidden(await call(adminB, "api", "saveInput", HM("maco", 1)), "admin B writes SIS Maco");
      assertForbidden(await call(adminA, "settings", "getSettings"), "admin site opens Pengaturan");
      assertForbidden(await call(adminA, "session", "getCompare"), "admin site opens Semua site");
      assertForbidden(await call(adminA, "api", "getSnapshot", { site: "tidak-ada" }), "unknown site");
      // Event id 1 belongs to SIS Maco (seed): through Uji B it does not exist.
      const del = await call(adminB, "api", "deleteEvent", { site: "uji-b", id: 1 });
      assert.match(del.text, /Baris tidak ditemukan/, "admin B cannot delete a SIS Maco event via Uji B");
    });

    await t.test("viewer: reads its site, every mutation 403", async () => {
      assertAllowed(await call(viewerA, "api", "getSnapshot", { site: "maco" }), "viewer reads SIS Maco");
      assertForbidden(await call(viewerA, "api", "getSnapshot", { site: "uji-b" }), "viewer reads Uji B");
      assertForbidden(await call(viewerA, "api", "saveInput", HM("maco", 17002)), "viewer saveInput");
      assertForbidden(await call(viewerA, "api", "deleteEvent", { site: "maco", id: 1 }), "viewer deleteEvent");
      assertForbidden(await call(viewerA, "api", "saveProblem", { site: "maco", id: null, nama: "X" }), "viewer saveProblem");
      await viewerA.goto(BASE + "/");
      await viewerA.waitForLoadState("networkidle");
      assert.equal(await viewerA.locator("header nav").getByRole("link", { name: "Catat", exact: true }).count(), 0, "viewer has no Catat");
    });

    await t.test("viewer_all: reads every site (also a new one), never writes, no Pengaturan", async () => {
      assertAllowed(await call(all, "api", "getSnapshot", { site: "maco" }), "viewer_all reads SIS Maco");
      assertAllowed(await call(all, "api", "getSnapshot", { site: "uji-b" }), "viewer_all reads Uji B");
      for (const site of ["maco", "uji-b"]) {
        assertForbidden(await call(all, "api", "saveInput", HM(site, 17003)), `viewer_all saveInput ${site}`);
        assertForbidden(await call(all, "api", "deleteEvent", { site, id: 1 }), `viewer_all deleteEvent ${site}`);
        assertForbidden(await call(all, "api", "importEvents", { site, rows: [{ jenis: "UPDATE HM", cn: "CP010-0004", tanggal: "2026-11-01", hm: 1, komponen: null, problem: null }] }), `viewer_all import ${site}`);
        assertForbidden(await call(all, "api", "deleteUnit", { site, cn: "CP010-0004" }), `viewer_all deleteUnit ${site}`);
      }
      assertForbidden(await call(all, "settings", "getSettings"), "viewer_all Pengaturan");
      assertForbidden(await call(all, "settings", "saveBranding", { name: "X", shortName: "X", accent: "", footer: "" }), "viewer_all saveBranding");
      const cmp = await call(all, "session", "getCompare");
      assertAllowed(cmp, "viewer_all Semua site");
      assert.match(cmp.text, /SIS Maco/);
      assert.match(cmp.text, /Uji B/);
      await createSite(sa, "uji-c", "Uji C");
      assertAllowed(await call(all, "api", "getSnapshot", { site: "uji-c" }), "a new site is visible to viewer_all at once");
      assertForbidden(await call(adminA, "api", "getSnapshot", { site: "uji-c" }), "but not to admin A");
      await all.goto(BASE + "/pengaturan");
      await all.waitForLoadState("networkidle");
      assert.ok(await all.getByText(/403|tidak punya akses|Khusus super admin/i).first().isVisible(), "Pengaturan shows the 403 page");
      await all.goto(BASE + "/semua-site");
      await all.waitForLoadState("networkidle");
      assert.ok(await all.getByText("Uji C").first().isVisible(), "Semua site lists the new site");
    });

    await t.test("revoking access takes effect immediately", async () => {
      await sa.goto(BASE + "/pengaturan?tab=user");
      await sa.waitForLoadState("networkidle");
      await sa.getByRole("button", { name: /viewer-a@example\.test/ }).first().click();
      const modal = sa.getByRole("dialog", { name: "Ubah viewer-a@example.test" });
      await modal.getByRole("combobox", { name: "Akses SIS Maco" }).click();
      await sa.getByRole("option", { name: "Tidak ada akses", exact: true }).click();
      await modal.getByRole("button", { name: "Simpan", exact: true }).click();
      await sa.getByRole("alertdialog").getByRole("button", { name: "Simpan", exact: true }).click();
      await sa.getByText("Akses tersimpan.", { exact: false }).first().waitFor({ timeout: 15000 });
      assertForbidden(await call(viewerA, "api", "getSnapshot", { site: "maco" }), "viewer after revoke");
    });

    await t.test("last super admin cannot be demoted", async () => {
      const myId = await sa.evaluate(async () => (await (await fetch("/api/auth/get-session")).json())?.user?.id);
      assert.ok(myId, "own id");
      const r = await call(sa, "settings", "updateUser", { id: myId, name: "Super Admin", globalRole: null, aktif: true, grants: [{ site: "maco", role: "admin" }] });
      assert.match(r.text, /minimal satu super admin/);
      assertAllowed(await call(sa, "settings", "getSettings"), "still super admin");
    });

    await t.test("temporary reset revokes sessions and forces a new password; Paksa logout = 401", async () => {
      await sa.goto(BASE + "/pengaturan?tab=user");
      await sa.waitForLoadState("networkidle");
      await sa.getByRole("button", { name: /admin-b@example\.test/ }).first().click();
      const modal = sa.getByRole("dialog", { name: "Ubah admin-b@example.test" });
      await modal.getByRole("button", { name: "Reset kata sandi (sementara)" }).click();
      await sa.getByRole("alertdialog").getByRole("button", { name: "Reset", exact: true }).click();
      const secret = sa.getByTestId("temp-password");
      await secret.waitFor({ timeout: 15000 });
      const temp = (await secret.innerText()).trim();
      await sa.getByRole("button", { name: "Selesai" }).click();
      assert.ok((await call(adminB, "api", "getSnapshot", { site: "uji-b" })).unauthorized, "old session is gone");
      await signIn(adminB, "admin-b@example.test", temp);
      await changePassword(adminB, temp);
      assertAllowed(await call(adminB, "api", "getSnapshot", { site: "uji-b" }), "admin B back in");

      await sa.goto(BASE + "/pengaturan?tab=user");
      await sa.waitForLoadState("networkidle");
      await sa.getByRole("button", { name: /all@example\.test/ }).first().click();
      await sa.getByRole("dialog", { name: "Ubah all@example.test" }).getByRole("button", { name: "Paksa logout" }).click();
      await sa.getByRole("alertdialog").getByRole("button", { name: "Paksa logout", exact: true }).click();
      await sa.getByRole("alertdialog").waitFor({ state: "hidden" });
      assert.ok((await call(all, "api", "getSnapshot", { site: "maco" })).unauthorized, "viewer_all signed out everywhere");
    });

    await t.test("audit log records the changes", async () => {
      const r = await call(sa, "settings", "listAudit", {});
      for (const aksi of ["tambah", "catat", "ubah_akses", "reset_sandi", "paksa_logout", "ganti_sandi"]) assert.match(r.text, new RegExp(aksi), aksi);
    });

    await t.test("Ubah kode site with data: super admin only, unique, cookie falls back", async () => {
      const r0 = await call(sa, "settings", "getSettings");
      const idB = Number(new RegExp(`"s":(\\d+)\\},\\{"t":1,"s":"uji-b"`).exec(r0.text)[1]);
      const site = (kode) => ({ id: idB, kode, nama: "Uji B", lokasi: "", aktif: true, copyFrom: null });
      assertAllowed(await call(adminB, "api", "saveUnit", { site: "uji-b", originalCn: "", cn: "UB-0001", model: "", eqType: "", kategori: "DUMP TRUCK", section: "", status: "Aktif", avgOverride: null }), "admin B adds a unit");
      assertAllowed(await call(adminB, "api", "saveInput", { site: "uji-b", jenis: "UPDATE HM", cn: "UB-0001", tanggal: "2026-11-01", hm: 10, lines: [] }), "admin B adds HM");
      assertAllowed(await call(adminB, "session", "setActiveSite", { site: "uji-b" }), "admin B remembers Uji B");
      const before = (await call(adminB, "api", "getSnapshot", { site: "uji-b" })).text;
      for (const [page, who] of [[adminA, "admin site"], [adminB, "admin site B"], [viewerA, "viewer"]]) {
        assertForbidden(await call(page, "settings", "saveSite", site("uji-bx")), `${who} renames a site`);
      }
      assert.match((await call(sa, "settings", "saveSite", site("maco"))).text, /Kode site \\"maco\\" sudah dipakai SIS Maco|sudah dipakai SIS Maco/, "duplicate kode rejected");
      assertAllowed(await call(sa, "settings", "saveSite", site("uji-bx")), "super admin renames Uji B (has data)");
      const after = (await call(adminB, "api", "getSnapshot", { site: "uji-bx" })).text;
      assert.equal(after.replaceAll("uji-bx", "uji-b"), before, "same data under the new kode");
      assertForbidden(await call(adminB, "api", "getSnapshot", { site: "uji-b" }), "old kode is gone");
      const ctx = await call(adminB, "session", "getAppContext");
      assertAllowed(ctx, "stale cookie: no error");
      assert.match(ctx.text, /uji-bx/, "falls back to an accessible site");
      const log = await call(sa, "settings", "listAudit", {});
      assert.match(log.text, /kode uji-b → uji-bx/);
      assertAllowed(await call(sa, "settings", "saveSite", site("uji-b")), "rename back");
    });

    await t.test("Hapus site: super admin only, exact code, never the last site, only that site's data", async () => {
      // Site ids come from getSettings (super admin).
      const siteId = async (kode) => {
        const r = await call(sa, "settings", "getSettings");
        const m = new RegExp(`"s":(\\d+)\\},\\{"t":1,"s":"${kode}"`).exec(r.text);
        assert.ok(m, `id of ${kode}`);
        return Number(m[1]);
      };
      const idB = await siteId("uji-b");
      const idMaco = await siteId("maco");
      // Uji B already has a unit + an HM reading (rename test above).

      await signIn(all, "all@example.test", NEW_PASSWORD); // signed out by "Paksa logout" above
      for (const [page, who] of [[adminA, "admin site"], [adminB, "admin site B"], [viewerA, "viewer"], [all, "viewer_all"]]) {
        assertForbidden(await call(page, "settings", "deleteSite", { id: idB, konfirmasiKode: "uji-b" }), `${who} deleteSite`);
      }
      assert.ok((await call(guest, "settings", "deleteSite", { id: idB, konfirmasiKode: "uji-b" })).unauthorized, "signed out deleteSite = Unauthorized");
      for (const wrong of ["", "UJI-B", "uji-b ", "maco"]) {
        const r = await call(sa, "settings", "deleteSite", { id: idB, konfirmasiKode: wrong });
        assert.match(r.text, /tidak cocok/, `wrong code ${JSON.stringify(wrong)}`);
      }
      assertAllowed(await call(all, "api", "getSnapshot", { site: "uji-b" }), "Uji B still there after wrong codes");

      const macoBefore = (await call(sa, "api", "getSnapshot", { site: "maco" })).text;

      // Uji C through the UI: the button stays disabled until the exact code is typed.
      await sa.goto(BASE + "/pengaturan?tab=site");
      await sa.waitForLoadState("networkidle");
      await sa.getByRole("button", { name: /Uji C/ }).first().click();
      await sa.getByRole("dialog", { name: "Ubah Uji C" }).getByRole("button", { name: "Hapus site" }).click();
      const dlg = sa.getByRole("alertdialog");
      await dlg.waitFor();
      assert.match(await dlg.innerText(), /Hapus site Uji C\?/);
      const go = dlg.getByRole("button", { name: "Hapus site" });
      assert.equal(await go.isDisabled(), true, "disabled before typing");
      await dlg.getByLabel("Ketik kode site (uji-c) untuk konfirmasi").fill("UJI-C");
      assert.equal(await go.isDisabled(), true, "disabled on a wrong code");
      await dlg.getByLabel("Ketik kode site (uji-c) untuk konfirmasi").fill("uji-c");
      assert.equal(await go.isDisabled(), false, "enabled on the exact code");
      await go.click();
      await sa.getByText("Uji C dihapus beserta datanya", { exact: false }).first().waitFor({ timeout: 15000 });
      await sa.getByRole("button", { name: /Uji C/ }).first().waitFor({ state: "detached", timeout: 10000 }); // list refreshed
      assertForbidden(await call(all, "api", "getSnapshot", { site: "uji-c" }), "Uji C gone");

      // Uji B (with data) by the server function; admin B keeps no access, SIS Maco unchanged.
      const del = await call(sa, "settings", "deleteSite", { id: idB, konfirmasiKode: "uji-b" });
      assertAllowed(del, "super admin deletes Uji B");
      assert.match(del.text, /"ok"/);
      assertForbidden(await call(all, "api", "getSnapshot", { site: "uji-b" }), "Uji B gone");
      assertForbidden(await call(adminB, "api", "getSnapshot", { site: "uji-b" }), "admin B lost Uji B");
      assert.equal((await call(sa, "api", "getSnapshot", { site: "maco" })).text, macoBefore, "SIS Maco snapshot identical");
      // An open page whose remembered site was deleted falls back to a remaining site.
      const ctx = await call(adminB, "session", "getAppContext");
      assert.ok(!/uji-b/.test(ctx.text), "deleted site not offered any more");

      const last = await call(sa, "settings", "deleteSite", { id: idMaco, konfirmasiKode: "maco" });
      assert.match(last.text, /Site terakhir tidak bisa dihapus/, "last site rejected");
      assertAllowed(await call(sa, "api", "getSnapshot", { site: "maco" }), "SIS Maco still there");

      const log = await call(sa, "settings", "listAudit", { aksi: "hapus" });
      assert.match(log.text, /Hapus site Uji B beserta datanya \(1 unit, 1 riwayat/);
      assert.match(log.text, /Hapus site Uji C/);
    });

    const userId = async (email) => {
      const r = await call(sa, "settings", "getSettings");
      const m = new RegExp(`\\{"t":1,"s":"([^"]+)"\\},\\{"t":1,"s":"[^"]*"\\},\\{"t":1,"s":"${email.replace(/[.]/g, "\\.")}"\\}`).exec(r.text);
      assert.ok(m, `id of ${email}`);
      return m[1];
    };

    await t.test("Ubah email user: super admin only, unique, signs the user out, new email logs in", async () => {
      const id = await userId("viewer-a@example.test");
      for (const [page, who] of [[adminA, "admin site"], [viewerA, "viewer"], [all, "viewer_all"]]) {
        assertForbidden(await call(page, "settings", "changeUserEmail", { id, email: "x@example.test" }), `${who} changeUserEmail`);
      }
      assert.match((await call(sa, "settings", "changeUserEmail", { id, email: "ALL@example.test" })).text, /sudah dipakai user lain/, "duplicate (case-insensitive)");
      assert.match((await call(sa, "settings", "changeUserEmail", { id, email: "bukan-email" })).text, /email|invalid/i, "bad format");
      await sa.goto(BASE + "/pengaturan?tab=user");
      await sa.waitForLoadState("networkidle");
      await sa.getByRole("button", { name: /viewer-a@example\.test/ }).first().click();
      await sa.getByRole("dialog", { name: "Ubah viewer-a@example.test" }).getByRole("button", { name: "Ubah email" }).click();
      const dlg = sa.getByRole("alertdialog");
      await dlg.getByLabel("Email baru").fill("viewer-a2@example.test");
      await dlg.getByRole("button", { name: "Ubah email" }).click();
      await sa.getByText("Email diganti ke viewer-a2@example.test", { exact: false }).first().waitFor({ timeout: 15000 });
      assert.ok((await call(viewerA, "api", "getSnapshot", { site: "maco" })).unauthorized, "old session signed out");
      await signIn(viewerA, "viewer-a2@example.test", NEW_PASSWORD);
      assertAllowed(await call(viewerA, "session", "getAppContext"), "new email signs in with the same password");
      assert.match((await call(sa, "settings", "listAudit", {})).text, /Ubah email viewer-a@example\.test → viewer-a2@example\.test/);
    });

    await t.test("Hapus user: super admin only, not yourself, typed email, history kept", async () => {
      const myId = await sa.evaluate(async () => (await (await fetch("/api/auth/get-session")).json())?.user?.id);
      const idA = await userId("admin-a@example.test");
      for (const [page, who] of [[adminA, "admin site"], [viewerA, "viewer"], [all, "viewer_all"]]) {
        assertForbidden(await call(page, "settings", "deleteUser", { id: idA, konfirmasiEmail: "admin-a@example.test" }), `${who} deleteUser`);
      }
      assert.ok((await call(guest, "settings", "deleteUser", { id: idA, konfirmasiEmail: "admin-a@example.test" })).unauthorized, "signed out = Unauthorized");
      assert.match((await call(sa, "settings", "deleteUser", { id: myId, konfirmasiEmail: EMAIL })).text, /akun sendiri/, "cannot delete yourself");
      assert.match((await call(sa, "settings", "deleteUser", { id: idA, konfirmasiEmail: "admin-b@example.test" })).text, /tidak cocok/, "wrong email");
      // Admin A wrote SIS Maco data earlier: the audit entry must survive.
      assert.match((await call(sa, "settings", "listAudit", { user: idA })).text, /admin-a@example\.test/);
      const macoBefore = (await call(sa, "api", "getSnapshot", { site: "maco" })).text;
      await sa.goto(BASE + "/pengaturan?tab=user");
      await sa.waitForLoadState("networkidle");
      await sa.getByRole("button", { name: /admin-a@example\.test/ }).first().click();
      await sa.getByRole("dialog", { name: "Ubah admin-a@example.test" }).getByRole("button", { name: "Hapus user" }).click();
      const dlg = sa.getByRole("alertdialog");
      const go = dlg.getByRole("button", { name: "Hapus user" });
      assert.equal(await go.isDisabled(), true, "disabled before typing");
      await dlg.getByLabel("Ketik email user (admin-a@example.test) untuk konfirmasi").fill("admin-a@example.test");
      await go.click();
      await sa.getByText("User admin-a@example.test dihapus", { exact: false }).first().waitFor({ timeout: 15000 });
      assert.ok((await call(adminA, "api", "getSnapshot", { site: "maco" })).unauthorized, "deleted user is signed out");
      assert.equal((await call(sa, "api", "getSnapshot", { site: "maco" })).text, macoBefore, "their data stays");
      const log = await call(sa, "settings", "listAudit", {});
      assert.match(log.text, /Hapus user Admin A .{1,8}admin-a@example\.test>/);
      assert.match(log.text, /"s":"admin-a@example\.test"\},\{"t":1,"s":"SIS Maco"\},\{"t":1,"s":"catat"\}/, "old 'catat' entry still shows admin A's email");
      // Own account: the button is disabled in the UI too.
      await sa.goto(BASE + "/pengaturan?tab=user");
      await sa.waitForLoadState("networkidle");
      await sa.getByRole("button", { name: /\(Anda\)/ }).click();
      assert.equal(await sa.getByRole("dialog", { name: `Ubah ${EMAIL}` }).getByRole("button", { name: "Hapus user" }).isDisabled(), true, "own account: disabled");
      await sa.keyboard.press("Escape");
    });

    await t.test("login rate limit: 6th wrong password in a minute is 429", { skip: process.env.E2E_SKIP_RATE_LIMIT ? "PGLite run" : false }, async () => {
      const page = await newPage(browser);
      await page.goto(BASE + "/login");
      const codes = await page.evaluate(async () => {
        const out = [];
        for (let i = 0; i < 6; i += 1) {
          const r = await fetch("/api/auth/sign-in/email", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "admin-a@example.test", password: "salah-salah-salah" }) });
          out.push(r.status);
        }
        return out;
      });
      assert.deepEqual(codes.slice(0, 5).every((c) => c === 401), true, String(codes));
      assert.equal(codes[5], 429, String(codes));
    });
  } finally {
    await browser.close();
  }
});
