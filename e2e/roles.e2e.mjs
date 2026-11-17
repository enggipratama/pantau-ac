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

    // Phone width: bottom bar with four pages + Lainnya; sign-in stays in the header; no hamburger.
    const phone = await (await browser.newContext({ viewport: { width: 375, height: 760 } })).newPage();
    await phone.goto(BASE + "/");
    await phone.waitForLoadState("networkidle");
    const bar = phone.locator("nav[aria-label='Menu utama']").last();
    for (const name of ["Hari ini", "Daftar", "Tren", "HM"]) {
      assert.ok(await bar.getByRole("link", { name, exact: true }).isVisible(), `${name} in bottom bar`);
    }
    assert.equal(await bar.getByRole("link", { name: "Catat", exact: true }).count(), 0, "guest bar has no Catat");
    assert.equal(await phone.getByRole("button", { name: /Buka menu/ }).count(), 0, "no hamburger");
    assert.ok(await phone.locator("header").getByRole("link", { name: /Masuk admin/ }).isVisible(), "Masuk admin in header");
    await bar.getByRole("button", { name: /^Lainnya/ }).click();
    for (const name of ["Master", "Panduan"]) {
      assert.ok(await phone.getByRole("dialog").getByRole("link", { name, exact: true }).isVisible(), `${name} under Lainnya`);
    }
    await phone.keyboard.press("Escape");
    await phone.getByRole("dialog").waitFor({ state: "hidden" });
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
    // The bottom sheet sits above the bottom bar, not under it.
    const sheetOnTop = await phone.evaluate(() => {
      const el = document.elementFromPoint(innerWidth / 2, innerHeight - 8);
      return Boolean(el?.closest("[role=dialog]"));
    });
    assert.ok(sheetOnTop, "sheet covers the bottom bar");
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
    await admin.getByRole("radio", { name: "Catat angka HM" }).click();
    await admin.getByRole("combobox", { name: /CN unit/ }).click();
    await admin.getByPlaceholder("Pilih unit").fill("CP010-0004");
    await admin.getByRole("option", { name: /^CP010-0004/ }).first().click();
    // HM is prefilled from the unit's last reading (editable).
    const hmBox = admin.getByLabel("Angka HM unit");
    await admin.locator("#hm-note").getByText(/HM terakhir|belum punya angka HM/).waitFor();
    if (/HM terakhir/.test(await admin.locator("#hm-note").innerText())) assert.notEqual(await hmBox.inputValue(), "", "HM prefilled");
    await hmBox.fill("17000");
    await admin.getByRole("button", { name: "Simpan", exact: true }).click();
    await admin.getByText(/Tersimpan\.|sudah dicatat/).first().waitFor({ timeout: 15000 });
    // Success toast (Sonner) inside the polite live region.
    if (/Tersimpan\./.test(await admin.getByText(/Tersimpan\.|sudah dicatat/).first().innerText())) {
      assert.ok(await admin.locator("section[aria-live] [data-sonner-toast]").filter({ hasText: "Tersimpan." }).count() >= 1, "success toast");
    }
    const save = posts.find((r) => fnName(r.url()).startsWith("saveInput"));
    assert.ok(save, "admin saveInput request seen");
    // Admin phone bar: Catat is a primary item; Tren moves under Lainnya; Keluar in header.
    await admin.setViewportSize({ width: 375, height: 760 });
    await admin.goto(BASE + "/");
    await admin.waitForLoadState("networkidle");
    const adminBar = admin.locator("nav[aria-label='Menu utama']").last();
    for (const name of ["Hari ini", "Catat", "Daftar", "HM"]) {
      assert.ok(await adminBar.getByRole("link", { name, exact: true }).isVisible(), `${name} in admin bar`);
    }
    assert.ok(await admin.locator("header").getByRole("button", { name: "Keluar" }).isVisible(), "Keluar in header");
    await adminBar.getByRole("button", { name: /^Lainnya/ }).click();
    for (const name of ["Tren", "Master", "Panduan"]) {
      assert.ok(await admin.getByRole("dialog").getByRole("link", { name, exact: true }).isVisible(), `${name} under admin Lainnya`);
    }
    await admin.keyboard.press("Escape");

    // Catatan row opens the Ubah sheet; Hapus sits at its bottom behind a confirm.
    await admin.goto(BASE + "/input");
    await admin.waitForLoadState("networkidle");
    await admin.getByRole("button", { name: /^Ubah catatan CP010-0004/ }).first().waitFor();
    assert.equal(await admin.locator("ul li").getByRole("button", { name: "Hapus", exact: true }).count(), 0, "no Hapus in list rows");
    await admin.locator("li", { hasText: "CP010-0004" }).first().locator("p").first().click();
    const sheet = admin.getByRole("dialog", { name: "Ubah CP010-0004" });
    await sheet.waitFor();
    await sheet.getByRole("button", { name: "Hapus catatan ini" }).click();
    const confirmBox = admin.getByRole("alertdialog", { name: /^Hapus catatan CP010-0004 tanggal / });
    await confirmBox.waitFor();
    await confirmBox.getByRole("button", { name: "Batal" }).click();
    await confirmBox.waitFor({ state: "hidden" });
    assert.ok(await sheet.isVisible(), "Ubah sheet stays open after Batal");
    await admin.keyboard.press("Escape");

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
