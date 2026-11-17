#!/usr/bin/env node
/**
 * Live role check against a running app (default http://localhost:8080):
 *   guest read OK, guest mutation rejected by the server, admin mutation OK.
 *
 *   E2E_ADMIN_EMAIL=... E2E_ADMIN_PASSWORD=... npm run test:e2e
 *
 * Use a throwaway database (PGLITE_DATA_DIR=/tmp/x npm run dev). On a fresh
 * database the admin account is created as the first-account owner. Needs
 * Chrome/Chromium (CHROME_PATH, default /usr/bin/google-chrome).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:8080";
const EMAIL = process.env.E2E_ADMIN_EMAIL;
const PASSWORD = process.env.E2E_ADMIN_PASSWORD;
const fnName = (url) => {
  const id = decodeURIComponent(new URL(url).pathname.split("/_serverFn/")[1] ?? "");
  try {
    return JSON.parse(Buffer.from(id, "base64url").toString()).export ?? "";
  } catch {
    return "";
  }
};

test("roles: guest reads, only admin writes", { skip: !EMAIL || !PASSWORD ? "set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD" : false }, async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", args: ["--no-sandbox"] });
  try {
    // Guest: read pages open without login, no write controls.
    const guest = await (await browser.newContext()).newPage();
    for (const path of ["/", "/monitoring", "/hm", "/tren", "/panduan", "/unit/DT030-0191"]) {
      await guest.goto(BASE + path);
      await guest.waitForLoadState("networkidle");
      assert.equal(new URL(guest.url()).pathname, path, `guest stays on ${path}`);
    }
    assert.equal(await guest.locator("header nav").getByRole("link", { name: "Masuk sebagai admin" }).count(), 1);
    assert.equal(await guest.locator("header nav").getByRole("link", { name: "Catat", exact: true }).count(), 0);
    await guest.goto(BASE + "/input");
    await guest.waitForLoadState("networkidle");
    assert.equal(await guest.getByRole("button", { name: "Simpan" }).count(), 0);
    await guest.goto(BASE + "/master");
    await guest.waitForLoadState("networkidle");
    assert.equal(await guest.getByRole("button", { name: /^Tambah/ }).count(), 0);

    // Phone width: hamburger opens a drawer with every page; Esc closes it.
    const phone = await (await browser.newContext({ viewport: { width: 375, height: 760 } })).newPage();
    await phone.goto(BASE + "/");
    await phone.waitForLoadState("networkidle");
    await phone.getByRole("button", { name: /^Buka menu/ }).click();
    const drawer = phone.getByRole("dialog", { name: "Menu" });
    for (const name of ["Hari ini", "Daftar", "Tren", "HM", "Master", "Panduan", "Masuk sebagai admin"]) {
      assert.ok(await drawer.getByRole("link", { name, exact: true }).isVisible(), `${name} in drawer`);
    }
    assert.equal(await drawer.getByRole("link", { name: "Catat", exact: true }).count(), 0, "guest drawer has no Catat");
    await phone.keyboard.press("Escape");
    await drawer.waitFor({ state: "hidden" });
    for (const path of ["/", "/monitoring", "/hm", "/tren", "/master", "/panduan", "/unit/DT030-0191"]) {
      await phone.goto(BASE + path);
      await phone.waitForLoadState("networkidle");
      assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, `no sideways scroll on ${path}`);
    }
    // "Semua indikator" opens a dialog instead of stretching the card.
    await phone.goto(BASE + "/monitoring");
    await phone.waitForLoadState("networkidle");
    await phone.getByRole("button", { name: "Semua indikator" }).first().click();
    assert.equal(await phone.getByRole("dialog").count(), 1, "indicator dialog open");
    await phone.keyboard.press("Escape");
    assert.equal(await phone.getByRole("link", { name: /Ubah catatan|Isi angka HM/ }).count(), 0, "guest sees no edit links");

    // Admin: sign in (first account on a fresh DB), save one HM reading.
    const admin = await (await browser.newContext()).newPage();
    const posts = [];
    admin.on("request", (r) => r.url().includes("/_serverFn/") && r.method() === "POST" && posts.push(r));
    await admin.goto(BASE + "/login");
    await admin.waitForLoadState("networkidle");
    const first = (await admin.getByLabel("Nama").count()) > 0;
    if (first) await admin.getByLabel("Nama").fill("Admin");
    await admin.getByLabel("Email").fill(EMAIL);
    await admin.getByLabel("Kata sandi").fill(PASSWORD);
    await admin.getByRole("button", { name: first ? "Buat akun" : "Masuk", exact: true }).click();
    await admin.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 });
    await admin.goto(BASE + "/input");
    await admin.waitForLoadState("networkidle");
    await admin.getByRole("button", { name: "Catat angka HM" }).click();
    await admin.getByRole("button", { name: "Pilih unit" }).click();
    await admin.getByPlaceholder("Pilih unit").fill("CP010-0004");
    await admin.getByRole("button", { name: /^CP010-0004/ }).first().click();
    // HM is prefilled from the unit's last reading (editable).
    const hmBox = admin.getByLabel("Angka HM unit");
    await admin.locator("#hm-note").getByText(/HM terakhir|belum punya angka HM/).waitFor();
    if (/HM terakhir/.test(await admin.locator("#hm-note").innerText())) assert.notEqual(await hmBox.inputValue(), "", "HM prefilled");
    await hmBox.fill("17000");
    await admin.getByRole("button", { name: "Simpan", exact: true }).click();
    await admin.getByText(/Tersimpan\.|sudah dicatat/).first().waitFor({ timeout: 15000 });
    const save = posts.find((r) => fnName(r.url()).startsWith("saveInput"));
    assert.ok(save, "admin saveInput request seen");

    // Guest replays the exact admin request: the server must refuse it.
    const replay = await guest.evaluate(
      async ({ url, body, type }) => {
        const res = await fetch(url, { method: "POST", body, headers: { "content-type": type, "x-tsr-serverfn": "true", accept: "application/json" } });
        return res.text();
      },
      { url: new URL(save.url()).pathname, body: save.postData(), type: save.headers()["content-type"] },
    );
    assert.match(replay, /Unauthorized/);
    assert.doesNotMatch(replay, /"ok"/);
  } finally {
    await browser.close();
  }
});
